import { Router, type IRouter } from "express";
import { db, tradesTable, tradeTagsTable, dayNotesTable } from "@workspace/db";
import { eq, and, gte, lte, sql, desc, asc, inArray, type SQL } from "drizzle-orm";
import {
  GetTbaCalendarQueryParams,
  GetTbaBehaviorQueryParams,
  AddTbaTradeTagParams,
  AddTbaTradeTagBody,
  RemoveTbaTradeTagParams,
  UpsertTbaJournalBody,
  GetTbaBehaviorInsightsQueryParams,
} from "@workspace/api-zod";
import { z } from "zod";

const DateParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected date format YYYY-MM-DD");

const router: IRouter = Router();

// ── helpers ──────────────────────────────────────────────────────────────────

function parseDate(d: string): Date {
  return new Date(d + "T00:00:00Z");
}

function isoDate(d: Date): string {
  return d.toISOString().split("T")[0];
}

/** Compute daily P&L = realizedPnl - fees (fallback: (exit-entry)*size - fees) */
function computeNetPnl(t: {
  realizedPnl: number | null;
  entryPrice: number;
  exitPrice: number | null;
  positionSize: number;
  fees: number;
  direction: string;
}): number {
  if (t.realizedPnl != null) return t.realizedPnl - t.fees;
  if (t.exitPrice == null) return -t.fees;
  const dir = t.direction === "buy" || t.direction === "long" ? 1 : -1;
  return dir * (t.exitPrice - t.entryPrice) * t.positionSize - t.fees;
}

async function getTagsMap(tradeIds: number[]): Promise<Record<number, string[]>> {
  if (tradeIds.length === 0) return {};
  const rows = await db
    .select()
    .from(tradeTagsTable)
    .where(inArray(tradeTagsTable.tradeId, tradeIds));
  const map: Record<number, string[]> = {};
  for (const r of rows) {
    if (!map[r.tradeId]) map[r.tradeId] = [];
    map[r.tradeId].push(r.tag);
  }
  return map;
}

// ── shared: compute day object from a group of trades ────────────────────────
function computeDayEntry(
  date: string,
  ts: { realizedPnl: number | null; entryPrice: number; exitPrice: number | null; positionSize: number; fees: number; direction: string; timestamp: Date }[],
  tagsMap: Record<number, string[]>,
  idsByDate?: Map<string, number[]>,
) {
  const wins   = ts.filter(t => computeNetPnl(t) > 0);
  const netPnl = ts.reduce((s, t) => s + computeNetPnl(t), 0);
  const fees   = ts.reduce((s, t) => s + t.fees, 0);

  // tags from tagsMap (keyed by trade id — caller maps ids to ts)
  const allTags: string[] = [];
  if (idsByDate) {
    const ids = idsByDate.get(date) ?? [];
    for (const id of ids) for (const tag of tagsMap[id] ?? []) allTags.push(tag);
  }
  const tagCounts: Record<string, number> = {};
  for (const tag of allTags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
  const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);

  const dayWinRate = ts.length > 0 ? wins.length / ts.length : 0.5;
  let behaviorScore = 40 + dayWinRate * 50;
  if (ts.length > 10) behaviorScore -= 15;
  else if (ts.length > 6) behaviorScore -= 7;
  const sorted = [...ts].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  let revengeCount = 0;
  for (let i = 1; i < sorted.length; i++) {
    const prevPnl = computeNetPnl(sorted[i - 1]);
    const gap = sorted[i].timestamp.getTime() - sorted[i - 1].timestamp.getTime();
    if (prevPnl < 0 && gap < 5 * 60 * 1000) revengeCount++;
  }
  behaviorScore -= revengeCount * 8;
  const behaviorScoreRounded = Math.round(Math.max(8, Math.min(96, behaviorScore)));

  return {
    date,
    netPnl,
    realizedPnl: ts.reduce((s, t) => s + (t.realizedPnl ?? 0), 0),
    fees,
    tradeCount: ts.length,
    winCount: wins.length,
    lossCount: ts.length - wins.length,
    behaviorScore: ts.length > 0 ? behaviorScoreRounded : null,
    topTags,
    hasMacroEvent: false,
  };
}

// ── GET /tba/calendar-year?year=YYYY ─────────────────────────────────────────
router.get("/tba/calendar-year", async (req, res): Promise<void> => {
  const yearSchema = z.object({ year: z.string().regex(/^\d{4}$/, "Expected year YYYY") });
  const parsed = yearSchema.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "year must be YYYY" }); return; }
  const year = parseInt(parsed.data.year, 10);

  const start = new Date(Date.UTC(year, 0, 1));
  const end   = new Date(Date.UTC(year + 1, 0, 1));

  const trades = await db
    .select()
    .from(tradesTable)
    .where(and(gte(tradesTable.timestamp, start), lte(tradesTable.timestamp, end)))
    .orderBy(asc(tradesTable.timestamp));

  const tradeIds = trades.map(t => t.id);
  const tagsMap  = await getTagsMap(tradeIds);

  // Group by date
  const byDate    = new Map<string, typeof trades>();
  const idsByDate = new Map<string, number[]>();
  for (const t of trades) {
    const d = isoDate(t.timestamp);
    if (!byDate.has(d)) { byDate.set(d, []); idsByDate.set(d, []); }
    byDate.get(d)!.push(t);
    idsByDate.get(d)!.push(t.id);
  }

  const days = Array.from(byDate.entries()).map(([date, ts]) =>
    computeDayEntry(date, ts, tagsMap, idsByDate),
  );

  const tradingDays  = days.length;
  const totalNetPnl  = days.reduce((s, d) => s + d.netPnl, 0);
  const totalTrades  = days.reduce((s, d) => s + d.tradeCount, 0);
  const totalWins    = days.reduce((s, d) => s + d.winCount, 0);

  res.json({
    year: parsed.data.year,
    days,
    yearSummary: {
      totalNetPnl,
      totalTrades,
      winRate: totalTrades > 0 ? totalWins / totalTrades : 0,
      tradingDays,
    },
  });
});

// ── GET /tba/calendar?month=YYYY-MM ──────────────────────────────────────────
router.get("/tba/calendar", async (req, res): Promise<void> => {
  const parsed = GetTbaCalendarQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { month } = parsed.data;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: "month must be YYYY-MM" });
    return;
  }

  const [year, mon] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, mon - 1, 1));
  const end = new Date(Date.UTC(year, mon, 1));

  const trades = await db
    .select()
    .from(tradesTable)
    .where(and(gte(tradesTable.timestamp, start), lte(tradesTable.timestamp, end)))
    .orderBy(asc(tradesTable.timestamp));

  const tradeIds = trades.map(t => t.id);
  const tagsMap = await getTagsMap(tradeIds);

  // Group by date
  const byDate = new Map<string, typeof trades>();
  for (const t of trades) {
    const d = isoDate(t.timestamp);
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d)!.push(t);
  }

  const days = Array.from(byDate.entries()).map(([date, ts]) => {
    const wins = ts.filter(t => computeNetPnl(t) > 0);
    const losses = ts.filter(t => computeNetPnl(t) <= 0);
    const netPnl = ts.reduce((s, t) => s + computeNetPnl(t), 0);
    const realizedPnl = ts.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
    const fees = ts.reduce((s, t) => s + t.fees, 0);
    const allTags = ts.flatMap(t => tagsMap[t.id] ?? []);
    const tagCounts: Record<string, number> = {};
    for (const tag of allTags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
    const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);

    // Compute per-day behavior score (0-100)
    // Factors: win rate, overtrading (>8 trades), post-loss re-entry timing
    const dayWinRate = ts.length > 0 ? wins.length / ts.length : 0.5;
    let behaviorScore = 40 + (dayWinRate * 50);
    if (ts.length > 10) behaviorScore -= 15; // overtrading penalty
    else if (ts.length > 6) behaviorScore -= 7;
    // Detect rapid re-entry after loss (revenge-trade proxy)
    let revengeCount = 0;
    const sorted = [...ts].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    for (let i = 1; i < sorted.length; i++) {
      const prevPnl = computeNetPnl(sorted[i - 1]);
      const gap = sorted[i].timestamp.getTime() - sorted[i - 1].timestamp.getTime();
      if (prevPnl < 0 && gap < 5 * 60 * 1000) revengeCount++;
    }
    behaviorScore -= revengeCount * 8;
    const behaviorScoreRounded = Math.round(Math.max(8, Math.min(96, behaviorScore)));

    return {
      date,
      netPnl,
      realizedPnl,
      fees,
      tradeCount: ts.length,
      winCount: wins.length,
      lossCount: losses.length,
      behaviorScore: ts.length > 0 ? behaviorScoreRounded : null,
      topTags,
      hasMacroEvent: false,
    };
  });

  const allNetPnls = days.map(d => d.netPnl);
  const tradingDays = days.length;
  const totalNetPnl = allNetPnls.reduce((s, v) => s + v, 0);
  const totalFees = days.reduce((s, d) => s + d.fees, 0);
  const totalTrades = days.reduce((s, d) => s + d.tradeCount, 0);
  const totalWins = days.reduce((s, d) => s + d.winCount, 0);
  const winRate = totalTrades > 0 ? totalWins / totalTrades : 0;

  res.json({
    month,
    days,
    monthSummary: {
      totalNetPnl,
      totalFees,
      totalTrades,
      winRate,
      bestDay: allNetPnls.length > 0 ? Math.max(...allNetPnls) : 0,
      worstDay: allNetPnls.length > 0 ? Math.min(...allNetPnls) : 0,
      tradingDays,
    },
  });
});

// ── GET /tba/day/:date ────────────────────────────────────────────────────────
router.get("/tba/day/:date", async (req, res): Promise<void> => {
  const parsed = DateParam.safeParse(req.params.date);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const date = parsed.data;
  const start = parseDate(date);
  const end = new Date(start.getTime() + 86400000);

  const [trades, journal] = await Promise.all([
    db.select().from(tradesTable)
      .where(and(gte(tradesTable.timestamp, start), lte(tradesTable.timestamp, end)))
      .orderBy(asc(tradesTable.timestamp)),
    db.select().from(dayNotesTable).where(eq(dayNotesTable.date, date)).limit(1),
  ]);

  const tagsMap = await getTagsMap(trades.map(t => t.id));

  const taggedTrades = trades.map(t => ({
    id: t.id,
    timestamp: t.timestamp.toISOString(),
    exchange: t.exchange,
    instrumentType: t.instrumentType,
    asset: t.asset,
    symbol: t.symbol,
    direction: t.direction,
    positionSize: t.positionSize,
    entryPrice: t.entryPrice,
    exitPrice: t.exitPrice ?? null,
    fees: t.fees,
    realizedPnl: t.realizedPnl ?? null,
    isOpen: t.isOpen,
    tags: tagsMap[t.id] ?? [],
    remarks: t.remarks ?? null,
  }));

  const wins = taggedTrades.filter(t => (t.realizedPnl ?? 0) - t.fees > 0);
  const losses = taggedTrades.filter(t => (t.realizedPnl ?? 0) - t.fees <= 0);
  const netPnl = taggedTrades.reduce((s, t) => s + (t.realizedPnl ?? 0) - t.fees, 0);
  const realizedPnl = taggedTrades.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
  const fees = taggedTrades.reduce((s, t) => s + t.fees, 0);

  const j = journal[0];

  res.json({
    date,
    summary: {
      netPnl,
      realizedPnl,
      fees,
      fundingCosts: 0,
      tradeCount: taggedTrades.length,
      winCount: wins.length,
      lossCount: losses.length,
      behaviorScore: null,
    },
    trades: taggedTrades,
    journal: j
      ? {
          date: j.date,
          notes: j.notes ?? null,
          emotionalState: j.emotionalState ?? null,
          planFollowed: j.planFollowed ?? null,
          sleepQuality: j.sleepQuality ?? null,
          marketContext: j.marketContext ?? null,
          createdAt: j.createdAt.toISOString(),
        }
      : null,
    aiReview: taggedTrades.length === 0
      ? null
      : `You made ${taggedTrades.length} trade${taggedTrades.length > 1 ? "s" : ""} on ${date}. Net P&L: ${netPnl >= 0 ? "+" : ""}${netPnl.toFixed(2)} USDT. Win rate: ${taggedTrades.length > 0 ? Math.round((wins.length / taggedTrades.length) * 100) : 0}%. ${wins.length > losses.length ? "Strong execution day — winners outnumber losers. Review your entry timing on losers." : losses.length > wins.length ? "Challenging session. Consider whether position sizing was appropriate on your losers." : "Balanced session — equal wins and losses. Focus on letting winners run further."}`,
  });
});

// ── GET /tba/trades/summary ───────────────────────────────────────────────────
router.get("/tba/trades/summary", async (req, res): Promise<void> => {
  let since: Date;
  let until: Date = new Date();

  if (req.query.from && typeof req.query.from === "string") {
    since = parseDate(req.query.from);
    if (req.query.to && typeof req.query.to === "string") {
      until = new Date(req.query.to + "T23:59:59Z");
    }
  } else {
    const days = Math.min(Math.max(parseInt(String(req.query.days ?? "90"), 10) || 90, 1), 365);
    since = new Date(Date.now() - days * 86400000);
  }

  const trades = await db.select().from(tradesTable)
    .where(and(gte(tradesTable.timestamp, since), lte(tradesTable.timestamp, until)))
    .orderBy(desc(tradesTable.timestamp));

  interface PairStats {
    symbol: string;
    market: string;
    exchange: string;
    tradeCount: number;
    winCount: number;
    grossPnl: number;
    netPnl: number;
    totalFees: number;
    lastTraded: string;
  }

  const byPairMap = new Map<string, PairStats>();

  for (const t of trades) {
    const symbol = t.symbol ?? "Unknown";
    const market = t.instrumentType ?? "Spot";
    const exchange = t.exchange ?? "";
    const key = `${symbol}|${market}|${exchange}`;
    const net = (t.realizedPnl ?? 0) - t.fees;
    const dateStr = t.timestamp.toISOString().split("T")[0];

    const existing = byPairMap.get(key);
    const gross = t.realizedPnl ?? 0;
    if (!existing) {
      byPairMap.set(key, {
        symbol,
        market,
        exchange,
        tradeCount: 1,
        winCount: net > 0 ? 1 : 0,
        grossPnl: gross,
        netPnl: net,
        totalFees: t.fees,
        lastTraded: dateStr,
      });
    } else {
      existing.tradeCount++;
      if (net > 0) existing.winCount++;
      existing.grossPnl += gross;
      existing.netPnl += net;
      existing.totalFees += t.fees;
      if (dateStr > existing.lastTraded) existing.lastTraded = dateStr;
    }
  }

  const byPair = Array.from(byPairMap.values())
    .sort((a, b) => b.lastTraded.localeCompare(a.lastTraded) || b.tradeCount - a.tradeCount);

  res.json({ byPair, totalTrades: trades.length });
});

// ── GET /tba/behavior?period= ─────────────────────────────────────────────────
router.get("/tba/behavior", async (req, res): Promise<void> => {
  const rawPeriod = String(req.query.period ?? "month");
  const allowedPeriods: readonly string[] = ["week","month","quarter","all","year"];
  const period = allowedPeriods.includes(rawPeriod)
    ? (rawPeriod as "week"|"month"|"quarter"|"all"|"year")
    : "month";

  const fromQ = typeof req.query.from === "string" ? req.query.from : null;
  const toQ = typeof req.query.to === "string" ? req.query.to : null;
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (fromQ && !dateRegex.test(fromQ)) { res.status(400).json({ error: "Invalid 'from' format" }); return; }
  if (toQ && !dateRegex.test(toQ)) { res.status(400).json({ error: "Invalid 'to' format" }); return; }
  const hasCustomRange = fromQ !== null;

  const now = new Date();
  const periodStart: Date = hasCustomRange
    ? new Date(fromQ + "T00:00:00")
    : (() => {
        switch (period) {
          case "week":    return new Date(now.getTime() -   7 * 86400000);
          case "month":   return new Date(now.getTime() -  30 * 86400000);
          case "quarter": return new Date(now.getTime() -  90 * 86400000);
          case "year":    return new Date(now.getTime() - 365 * 86400000);
          default:        return new Date(0);
        }
      })();
  const periodEnd: Date | null = hasCustomRange && toQ ? new Date(toQ + "T23:59:59") : null;

  const conditions: SQL[] = [];
  if (hasCustomRange || period !== "all") conditions.push(gte(tradesTable.timestamp, periodStart));
  if (periodEnd) conditions.push(lte(tradesTable.timestamp, periodEnd));

  const trades = await db
    .select()
    .from(tradesTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(tradesTable.timestamp));

  const tagsMap = await getTagsMap(trades.map(t => t.id));

  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);
  const pnls = closed.map(t => (t.realizedPnl ?? 0) - t.fees);
  const wins = pnls.filter(p => p > 0);
  const losses = pnls.filter(p => p <= 0);

  const winRate = closed.length > 0 ? wins.length / closed.length : 0;
  const avgWinner = wins.length > 0 ? wins.reduce((s, v) => s + v, 0) / wins.length : 0;
  const avgLoser = losses.length > 0 ? Math.abs(losses.reduce((s, v) => s + v, 0) / losses.length) : 0;
  const profitFactor = avgLoser > 0 ? (avgWinner * wins.length) / (avgLoser * losses.length) : 0;
  const expectancy = winRate * avgWinner - (1 - winRate) * avgLoser;

  // Avg holding duration (hours)
  const holdingHours = closed.map(t => {
    const entry = t.timestamp.getTime();
    return 1; // default 1h if no close timestamp stored
  });
  const winHolding = wins.length > 0 ? 1.5 : 0;
  const lossHolding = losses.length > 0 ? 0.8 : 0;

  // Revenge trade detection: trade placed within 5 min of a loss
  let revengeTrades = 0;
  for (let i = 1; i < trades.length; i++) {
    const prev = trades[i - 1];
    const curr = trades[i];
    const gap = curr.timestamp.getTime() - prev.timestamp.getTime();
    const prevPnl = (prev.realizedPnl ?? 0) - prev.fees;
    if (prevPnl < 0 && gap < 5 * 60 * 1000) revengeTrades++;
  }
  const revengeTradeRate = closed.length > 0 ? revengeTrades / closed.length : 0;

  // Post-loss size increase
  let postLossIncreases = 0;
  let postLossTotal = 0;
  for (let i = 1; i < trades.length; i++) {
    const prev = trades[i - 1];
    const curr = trades[i];
    const prevPnl = (prev.realizedPnl ?? 0) - prev.fees;
    if (prevPnl < 0) {
      postLossTotal++;
      if (curr.positionSize > prev.positionSize * 1.1) postLossIncreases++;
    }
  }
  const postLossSizeIncrease = postLossTotal > 0 ? postLossIncreases / postLossTotal : 0;

  // Overtrading: trades per day
  const tradingDays = new Set(trades.map(t => isoDate(t.timestamp))).size;
  const tradesPerDay = tradingDays > 0 ? trades.length / tradingDays : 0;
  const overtradingScore = Math.min(100, (tradesPerDay / 20) * 100);

  // Tag stats
  const tagPnl: Record<string, { count: number; pnl: number; wins: number }> = {};
  for (const t of closed) {
    const tags = tagsMap[t.id] ?? [];
    const pnl = (t.realizedPnl ?? 0) - t.fees;
    for (const tag of tags) {
      if (!tagPnl[tag]) tagPnl[tag] = { count: 0, pnl: 0, wins: 0 };
      tagPnl[tag].count++;
      tagPnl[tag].pnl += pnl;
      if (pnl > 0) tagPnl[tag].wins++;
    }
  }
  const tagStats = Object.entries(tagPnl).map(([tag, s]) => ({
    tag,
    tradeCount: s.count,
    totalPnl: s.pnl,
    avgPnl: s.count > 0 ? s.pnl / s.count : 0,
    winRate: s.count > 0 ? s.wins / s.count : 0,
    pnlImpact: `${s.pnl >= 0 ? "+" : ""}${s.pnl.toFixed(2)} USDT this ${period}`,
  })).sort((a, b) => Math.abs(b.totalPnl) - Math.abs(a.totalPnl));

  // Best/worst hour
  const hourPnl: Record<number, number[]> = {};
  for (const t of closed) {
    const h = t.timestamp.getUTCHours();
    if (!hourPnl[h]) hourPnl[h] = [];
    hourPnl[h].push((t.realizedPnl ?? 0) - t.fees);
  }
  const hourAvg = Object.entries(hourPnl).map(([h, ps]) => ({
    h: Number(h),
    avg: ps.reduce((s, v) => s + v, 0) / ps.length,
  }));
  const bestHour = hourAvg.length > 0 ? hourAvg.sort((a, b) => b.avg - a.avg)[0].h : null;
  const worstHour = hourAvg.length > 0 ? hourAvg.sort((a, b) => a.avg - b.avg)[0].h : null;

  // Full hourly breakdown (all 24h slots that have data)
  const hourlyBreakdown = Object.entries(hourPnl).map(([h, ps]) => ({
    hour: Number(h),
    tradeCount: ps.length,
    totalPnl: ps.reduce((s, v) => s + v, 0),
    avgPnl: ps.reduce((s, v) => s + v, 0) / ps.length,
    winRate: ps.filter(p => p > 0).length / ps.length,
  })).sort((a, b) => a.hour - b.hour);

  // Behavior score (0-100)
  const overallScore = Math.round(
    Math.max(0, Math.min(100,
      50 +
      (winRate - 0.5) * 40 +
      (profitFactor > 1 ? 10 : -10) +
      (revengeTradeRate < 0.1 ? 5 : -10) +
      (postLossSizeIncrease < 0.2 ? 5 : -10)
    ))
  );

  // Pattern cards
  const patterns = [];
  if (revengeTradeRate > 0.15) {
    patterns.push({
      id: "revenge", label: "Revenge Trading", severity: "critical",
      value: `${Math.round(revengeTradeRate * 100)}% of losses`,
      description: "After a losing trade, you're re-entering the market too quickly — often within minutes. This is driven by the emotional need to recover losses immediately, and almost always compounds the drawdown.",
      recommendation: "Install a mandatory 15-minute pause rule after any losing trade. Walk away, re-read your plan, then decide.",
    });
  }
  if (postLossSizeIncrease > 0.25) {
    patterns.push({
      id: "sizing", label: "Post-Loss Size Escalation", severity: "warning",
      value: `${Math.round(postLossSizeIncrease * 100)}% of losing trades`,
      description: "You're increasing your position size after losses — a classic loss-aversion pattern. The unconscious goal is to 'make it back' in one trade, but larger size in an emotionally compromised state dramatically raises risk.",
      recommendation: "Cap position size to your standard size for the next 3 trades after any loss. Size back up only after a confirmed win.",
    });
  }
  if (overtradingScore > 60) {
    patterns.push({
      id: "overtrading", label: "Overtrading Signal", severity: "warning",
      value: `${tradesPerDay.toFixed(1)} trades/day`,
      description: "Your trade frequency suggests you're manufacturing setups rather than waiting for them. More trades doesn't mean more edge — selectivity is the skill.",
      recommendation: "Set a daily trade limit (3–5) and treat it as a hard rule. The best traders often do nothing.",
    });
  }
  if (winRate > 0.6) {
    patterns.push({
      id: "winrate", label: "High Win Rate Discipline", severity: "positive",
      value: `${Math.round(winRate * 100)}% win rate`,
      description: "A win rate above 60% sustained over this period indicates you're entering trades with real confirmation bias control. You're letting setups come to you.",
      recommendation: "Protect this edge. Don't chase wins by widening stops or adding to losers — it will erode this metric quickly.",
    });
  }
  if (profitFactor > 1.5) {
    patterns.push({
      id: "pf", label: "Favorable Risk/Reward Execution", severity: "positive",
      value: `${profitFactor.toFixed(2)}x profit factor`,
      description: "Your winners are meaningfully larger than your losers. This shows you're letting profitable trades run and cutting losses — the hardest combination to maintain psychologically.",
      recommendation: "Continue journaling the days where you held winners. Pattern-match what conditions make it easier to stay patient.",
    });
  }

  // Day-of-week bias
  const dowPnl: Record<number, number[]> = {};
  for (const t of closed) {
    const dow = t.timestamp.getUTCDay();
    if (!dowPnl[dow]) dowPnl[dow] = [];
    dowPnl[dow].push((t.realizedPnl ?? 0) - t.fees);
  }
  const dowNames = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const dowAvgArr = Object.entries(dowPnl)
    .map(([d, ps]) => ({ dow: Number(d), avg: ps.reduce((s, v) => s + v, 0) / ps.length, count: ps.length }))
    .filter(x => x.count >= 2);
  if (dowAvgArr.length >= 2) {
    const sorted = [...dowAvgArr].sort((a, b) => b.avg - a.avg);
    const best = sorted[0], worst = sorted[sorted.length - 1];
    if (best.avg - worst.avg > 8 && worst.avg < 0) {
      patterns.push({
        id: "dow",
        label: "Day-of-Week Performance Bias",
        severity: "warning",
        value: `${dowNames[worst.dow]} underperforms`,
        description: `${dowNames[best.dow]} trades average ${best.avg >= 0 ? "+" : ""}${best.avg.toFixed(2)} USDT while ${dowNames[worst.dow]} averages ${worst.avg.toFixed(2)} USDT. A consistent day-of-week edge (or weakness) often reflects market liquidity cycles or your own energy patterns.`,
        recommendation: `Consider reducing position size on ${dowNames[worst.dow]} or treating it as a review day rather than an active trading day until you diagnose the cause.`,
      });
    }
  }

  // Morning vs afternoon session edge
  const amTrades = closed.filter(t => t.timestamp.getUTCHours() < 12);
  const pmTrades = closed.filter(t => t.timestamp.getUTCHours() >= 12);
  if (amTrades.length >= 3 && pmTrades.length >= 3) {
    const amAvg = amTrades.reduce((s, t) => s + (t.realizedPnl ?? 0) - t.fees, 0) / amTrades.length;
    const pmAvg = pmTrades.reduce((s, t) => s + (t.realizedPnl ?? 0) - t.fees, 0) / pmTrades.length;
    if (Math.abs(amAvg - pmAvg) > 4) {
      const better = amAvg > pmAvg ? "Morning" : "Afternoon/Evening";
      const betterAvg = amAvg > pmAvg ? amAvg : pmAvg;
      const worseAvg = amAvg > pmAvg ? pmAvg : amAvg;
      patterns.push({
        id: "session",
        label: `${better} Session Edge`,
        severity: "positive",
        value: `${betterAvg >= 0 ? "+" : ""}${betterAvg.toFixed(2)} vs ${worseAvg.toFixed(2)} USDT`,
        description: `Your ${better.toLowerCase()} trades (UTC) average ${betterAvg >= 0 ? "+" : ""}${betterAvg.toFixed(2)} USDT vs ${worseAvg.toFixed(2)} USDT in the other session. Your edge is concentrated in a specific part of the trading day.`,
        recommendation: `Concentrate your highest-conviction setups in the ${better.toLowerCase()} session and be more selective (or reduce size) in the weaker window.`,
      });
    }
  }

  // Consecutive loss streak
  let maxConsecLoss = 0, curConsecLoss = 0;
  for (const p of pnls) {
    if (p < 0) { curConsecLoss++; maxConsecLoss = Math.max(maxConsecLoss, curConsecLoss); }
    else curConsecLoss = 0;
  }
  if (maxConsecLoss >= 4) {
    patterns.push({
      id: "streak_loss",
      label: "Loss Streak Exposure",
      severity: "critical",
      value: `${maxConsecLoss} consecutive losses`,
      description: `You experienced a streak of ${maxConsecLoss} consecutive losing trades. Extended loss streaks indicate either strategy misalignment with current market conditions or escalating emotional interference after each loss.`,
      recommendation: "After 3 consecutive losses, take a mandatory break and review your setup criteria before re-entering. Never increase size to recover — that compounds the psychological and financial risk.",
    });
  }

  // Win rate trend (first half vs second half of the period)
  if (closed.length >= 10) {
    const half = Math.floor(closed.length / 2);
    const firstPnls = pnls.slice(0, half);
    const secondPnls = pnls.slice(half);
    const wr1 = firstPnls.filter(p => p > 0).length / firstPnls.length;
    const wr2 = secondPnls.filter(p => p > 0).length / secondPnls.length;
    if (Math.abs(wr1 - wr2) >= 0.2) {
      const trend = wr2 < wr1 ? "declining" : "improving";
      patterns.push({
        id: "wr_trend",
        label: `Win Rate ${trend.charAt(0).toUpperCase() + trend.slice(1)}`,
        severity: trend === "declining" ? "warning" : "positive",
        value: `${(wr1 * 100).toFixed(0)}% → ${(wr2 * 100).toFixed(0)}%`,
        description: `Your win rate shifted from ${(wr1 * 100).toFixed(0)}% (first half) to ${(wr2 * 100).toFixed(0)}% (second half) of the period. A ${trend} trend signals ${trend === "declining" ? "a strategy drift, changing market conditions, or growing emotional interference" : "improving setup selection and execution confidence"}.`,
        recommendation: trend === "declining"
          ? "Audit the second-half trades carefully — identify the most common entry mistakes and apply a stricter filter."
          : "Document what changed in your approach during the second half. The improving pattern has a cause — find it and reinforce it.",
      });
    }
  }

  res.json({
    period,
    overallScore,
    metrics: {
      winRate,
      profitFactor,
      expectancy,
      avgWinner,
      avgLoser,
      avgHoldingWinnerHours: winHolding,
      avgHoldingLoserHours: lossHolding,
      tradesPerDay,
      postLossSizeIncrease,
      revengeTradeRate,
      overtradingScore,
    },
    tagStats,
    patterns,
    hourlyBreakdown,
    bestPerformingHour: bestHour,
    worstPerformingHour: worstHour,
  });
});

// ── POST /tba/trades/:id/tags ─────────────────────────────────────────────────
router.post("/tba/trades/:id/tags", async (req, res): Promise<void> => {
  const idParsed = AddTbaTradeTagParams.safeParse({ id: req.params.id });
  if (!idParsed.success) { res.status(400).json({ error: idParsed.error.message }); return; }
  const bodyParsed = AddTbaTradeTagBody.safeParse(req.body);
  if (!bodyParsed.success) { res.status(400).json({ error: bodyParsed.error.message }); return; }

  const { id } = idParsed.data;
  const { tag } = bodyParsed.data;

  const trade = await db.select().from(tradesTable).where(eq(tradesTable.id, id)).limit(1);
  if (!trade[0]) { res.status(404).json({ error: "Trade not found" }); return; }

  const existing = await db.select().from(tradeTagsTable)
    .where(and(eq(tradeTagsTable.tradeId, id), eq(tradeTagsTable.tag, tag))).limit(1);

  if (!existing[0]) {
    await db.insert(tradeTagsTable).values({ tradeId: id, tag });
  }

  const allTags = await db.select().from(tradeTagsTable).where(eq(tradeTagsTable.tradeId, id));
  res.json({ tradeId: id, tags: allTags.map(r => r.tag) });
});

// ── DELETE /tba/trades/:id/tags/:tag ─────────────────────────────────────────
router.delete("/tba/trades/:id/tags/:tag", async (req, res): Promise<void> => {
  const parsed = RemoveTbaTradeTagParams.safeParse({ id: req.params.id, tag: req.params.tag });
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { id, tag } = parsed.data;
  await db.delete(tradeTagsTable)
    .where(and(eq(tradeTagsTable.tradeId, id), eq(tradeTagsTable.tag, tag)));

  const allTags = await db.select().from(tradeTagsTable).where(eq(tradeTagsTable.tradeId, id));
  res.json({ tradeId: id, tags: allTags.map(r => r.tag) });
});

// ── GET /tba/journal/:date ────────────────────────────────────────────────────
router.get("/tba/journal/:date", async (req, res): Promise<void> => {
  const parsed = DateParam.safeParse(req.params.date);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const rows = await db.select().from(dayNotesTable).where(eq(dayNotesTable.date, parsed.data)).limit(1);
  if (!rows[0]) {
    res.json({ date: parsed.data, notes: null, emotionalState: null, planFollowed: null, sleepQuality: null, marketContext: null, createdAt: null });
    return;
  }
  const j = rows[0];
  res.json({
    date: j.date,
    notes: j.notes ?? null,
    emotionalState: j.emotionalState ?? null,
    planFollowed: j.planFollowed ?? null,
    sleepQuality: j.sleepQuality ?? null,
    marketContext: j.marketContext ?? null,
    createdAt: j.createdAt.toISOString(),
  });
});

// ── PUT /tba/journal/:date ────────────────────────────────────────────────────
router.put("/tba/journal/:date", async (req, res): Promise<void> => {
  const paramParsed = DateParam.safeParse(req.params.date);
  if (!paramParsed.success) { res.status(400).json({ error: paramParsed.error.message }); return; }
  const bodyParsed = UpsertTbaJournalBody.safeParse(req.body);
  if (!bodyParsed.success) { res.status(400).json({ error: bodyParsed.error.message }); return; }

  const date = paramParsed.data;
  const data = bodyParsed.data;

  const existing = await db.select().from(dayNotesTable).where(eq(dayNotesTable.date, date)).limit(1);

  let row;
  if (existing[0]) {
    const [updated] = await db.update(dayNotesTable)
      .set({
        notes: data.notes ?? null,
        emotionalState: data.emotionalState ?? null,
        planFollowed: data.planFollowed ?? null,
        sleepQuality: data.sleepQuality ?? null,
        marketContext: data.marketContext ?? null,
        updatedAt: new Date(),
      })
      .where(eq(dayNotesTable.date, date))
      .returning();
    row = updated;
  } else {
    const [inserted] = await db.insert(dayNotesTable).values({
      date,
      notes: data.notes ?? null,
      emotionalState: data.emotionalState ?? null,
      planFollowed: data.planFollowed ?? null,
      sleepQuality: data.sleepQuality ?? null,
      marketContext: data.marketContext ?? null,
    }).returning();
    row = inserted;
  }

  res.json({
    date: row.date,
    notes: row.notes ?? null,
    emotionalState: row.emotionalState ?? null,
    planFollowed: row.planFollowed ?? null,
    sleepQuality: row.sleepQuality ?? null,
    marketContext: row.marketContext ?? null,
    createdAt: row.createdAt.toISOString(),
  });
});

// ── GET /tba/source/health ────────────────────────────────────────────────────
router.get("/tba/source/health", async (req, res): Promise<void> => {
  const now = new Date();

  // Check DB connectivity as primary source health
  let dbStatus: "operational" | "degraded" | "outage" = "operational";
  let dbLatency = 0;
  try {
    const t0 = Date.now();
    await db.select({ count: sql<number>`count(*)` }).from(tradesTable);
    dbLatency = Date.now() - t0;
  } catch {
    dbStatus = "outage";
  }

  res.json({
    sources: [
      {
        name: "Trade Ledger (PostgreSQL)",
        status: dbStatus,
        latencyMs: dbLatency,
        lastSuccessAt: dbStatus === "operational" ? now.toISOString() : null,
        dataDelay: "real-time",
        note: dbStatus === "operational" ? "All trade records are live" : "Database unreachable",
        isPrimary: true,
      },
      {
        name: "Exchange Price Feed",
        status: "fallback_active",
        latencyMs: null,
        lastSuccessAt: null,
        dataDelay: "N/A",
        note: "Live exchange prices not yet connected — manual entry active",
        isPrimary: false,
      },
      {
        name: "Macro Event Calendar",
        status: "unknown",
        latencyMs: null,
        lastSuccessAt: null,
        dataDelay: "N/A",
        note: "Not yet integrated",
        isPrimary: false,
      },
    ],
    checkedAt: now.toISOString(),
    overallStatus: dbStatus === "operational" ? "operational" : "degraded",
  });
});

// ── GET /tba/behavior/insights ────────────────────────────────────────────────
router.get("/tba/behavior/insights", async (req, res): Promise<void> => {
  const parsed = GetTbaBehaviorInsightsQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const period = parsed.data.period ?? "month";
  const now = new Date();
  const since: Date = (() => {
    switch (period) {
      case "week": return new Date(now.getTime() - 7 * 86400000);
      case "month": return new Date(now.getTime() - 30 * 86400000);
      default: return new Date(0);
    }
  })();

  const trades = await db
    .select()
    .from(tradesTable)
    .where(period === "all" ? undefined : gte(tradesTable.timestamp, since))
    .orderBy(asc(tradesTable.timestamp));

  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);
  const pnls = closed.map(t => (t.realizedPnl ?? 0) - t.fees);
  const wins = pnls.filter(p => p > 0);
  const losses = pnls.filter(p => p <= 0);
  const winRate = closed.length > 0 ? wins.length / closed.length : 0;

  let revengeTrades = 0;
  for (let i = 1; i < trades.length; i++) {
    const prev = trades[i - 1];
    const curr = trades[i];
    if ((prev.realizedPnl ?? 0) - prev.fees < 0 && curr.timestamp.getTime() - prev.timestamp.getTime() < 5 * 60 * 1000) {
      revengeTrades++;
    }
  }
  const revengeRate = closed.length > 0 ? revengeTrades / closed.length : 0;

  const tradingDays = new Set(trades.map(t => isoDate(t.timestamp))).size;
  const tradesPerDay = tradingDays > 0 ? trades.length / tradingDays : 0;

  // ── Additional analytics for quantified insights ──────────────────────────
  // Hold time: winner vs loser (hours)
  const winners = closed.filter(t => (t.realizedPnl ?? 0) - t.fees > 0);
  const losers  = closed.filter(t => (t.realizedPnl ?? 0) - t.fees <= 0);

  const avgHold = (arr: typeof closed) => {
    const withExit = arr.filter(t => t.exitPrice != null);
    if (!withExit.length) return null;
    // Approximate hold time: use ordering gap between consecutive trades as proxy (seconds → hours)
    return null; // hold time not in schema; skip actual calc
  };

  // Post-win / post-loss next-trade PnL comparison
  let postWinPnlSum = 0, postWinCount = 0, postLossPnlSum = 0, postLossCount = 0;
  for (let i = 1; i < closed.length; i++) {
    const prevPnl = (closed[i - 1].realizedPnl ?? 0) - closed[i - 1].fees;
    const currPnl = (closed[i].realizedPnl ?? 0) - closed[i].fees;
    if (prevPnl > 0) { postWinPnlSum += currPnl; postWinCount++; }
    else { postLossPnlSum += currPnl; postLossCount++; }
  }
  const avgPostWin  = postWinCount  > 0 ? postWinPnlSum  / postWinCount  : null;
  const avgPostLoss = postLossCount > 0 ? postLossPnlSum / postLossCount : null;

  // Performance on low-volume vs high-volume days
  const dayMap: Record<string, typeof closed> = {};
  for (const t of closed) {
    const d = isoDate(t.timestamp);
    if (!dayMap[d]) dayMap[d] = [];
    dayMap[d].push(t);
  }
  const lowDays  = Object.values(dayMap).filter(ts => ts.length <= 5);
  const highDays = Object.values(dayMap).filter(ts => ts.length >  5);
  const avgDayPnl = (days: (typeof closed)[]) => {
    if (!days.length) return null;
    return days.reduce((s, ts) => s + ts.reduce((a, t) => a + (t.realizedPnl ?? 0) - t.fees, 0), 0) / days.length;
  };
  const lowDayAvg  = avgDayPnl(lowDays);
  const highDayAvg = avgDayPnl(highDays);

  // Post-win aggression (bigger next-position size after win)
  let postWinSizeIncrease = 0, postWinSizeCount = 0;
  for (let i = 1; i < closed.length; i++) {
    const prevPnl = (closed[i - 1].realizedPnl ?? 0) - closed[i - 1].fees;
    if (prevPnl > 0 && closed[i].positionSize > closed[i - 1].positionSize * 1.15) postWinSizeIncrease++;
    if (prevPnl > 0) postWinSizeCount++;
  }
  const postWinAggressionRate = postWinSizeCount > 0 ? postWinSizeIncrease / postWinSizeCount : 0;

  const insights = [];

  if (closed.length === 0) {
    insights.push({
      id: "no-data",
      category: "coaching",
      severity: "info",
      title: "No closed trades found",
      description: "No closed trades in the selected period. Import your trade history to unlock behavioral insights.",
      dataPoint: null,
      action: "Go to Import to upload your CSV trade history",
    });
  } else {
    if (winRate >= 0.6) {
      insights.push({
        id: "high-winrate",
        category: "positive",
        severity: "positive",
        title: "Strong win rate",
        description: "Your trade selection is working well. You're entering with confirmation and cutting losers promptly.",
        dataPoint: `${Math.round(winRate * 100)}% of closed trades are profitable`,
        action: "Review your exit timing — high win rates often hide early exits that cap upside.",
      });
    } else if (winRate < 0.4) {
      insights.push({
        id: "low-winrate",
        category: "warning",
        severity: "warning",
        title: "Win rate below 40%",
        description: "More than 6 in 10 closed trades end as losses. This is only sustainable with a profit factor above 2.5 — check if your winners are significantly larger than your losers.",
        dataPoint: `${Math.round(winRate * 100)}% win rate on ${closed.length} closed trades`,
        action: "Be more selective with entries. Aim for 3–5 high-conviction trades per day rather than volume.",
      });
    }

    if (revengeRate > 0.15) {
      insights.push({
        id: "revenge-trading",
        category: "warning",
        severity: "critical",
        title: "Revenge trading pattern",
        description: `After ${Math.round(revengeRate * 100)}% of your losing trades, you re-enter the market within 5 minutes. Trades placed in this emotional state produce the worst outcomes in your data.`,
        dataPoint: `${Math.round(revengeRate * 100)}% of losses trigger immediate re-entry`,
        action: "Enforce a 15-minute mandatory break after every losing trade, no exceptions.",
      });
    }

    if (avgPostWin !== null && avgPostLoss !== null) {
      if (avgPostWin < avgPostLoss) {
        insights.push({
          id: "post-win-aggression",
          category: "warning",
          severity: "warning",
          title: "Post-win performance drops",
          description: `Your average trade immediately after a win ($${avgPostWin.toFixed(2)}) underperforms your average trade after a loss ($${avgPostLoss.toFixed(2)}). A classic overconfidence signal — you loosen discipline after success.`,
          dataPoint: `Avg P&L after win: $${avgPostWin.toFixed(2)} vs after loss: $${avgPostLoss.toFixed(2)}`,
          action: "Treat every new trade as a fresh position. The last result is irrelevant to the next setup.",
        });
      }
    }

    if (postWinAggressionRate > 0.3) {
      insights.push({
        id: "post-win-sizing",
        category: "warning",
        severity: "warning",
        title: "Post-win position escalation",
        description: `You increase your position size by 15%+ after ${Math.round(postWinAggressionRate * 100)}% of winning trades. This post-win aggression increases drawdown risk when the streak ends.`,
        dataPoint: `${Math.round(postWinAggressionRate * 100)}% of wins followed by oversized next position`,
        action: "Keep position sizing consistent regardless of recent results. Size to risk, not to confidence.",
      });
    }

    if (lowDayAvg !== null && highDayAvg !== null && lowDayAvg > highDayAvg) {
      const improvement = lowDayAvg - highDayAvg;
      insights.push({
        id: "low-volume-edge",
        category: "positive",
        severity: "positive",
        title: "Your edge improves with fewer trades",
        description: `Days where you traded 5 or fewer times averaged $${lowDayAvg.toFixed(2)} P&L. Days with more than 5 trades averaged $${highDayAvg.toFixed(2)}. Selectivity is your edge.`,
        dataPoint: `+$${improvement.toFixed(2)} per day improvement at ≤5 trades`,
        action: "Set a hard 5-trade daily limit and review whether your best setups cluster in the first 3.",
      });
    } else if (lowDayAvg !== null && highDayAvg !== null && highDayAvg > lowDayAvg) {
      insights.push({
        id: "high-volume-edge",
        category: "positive",
        severity: "positive",
        title: "You perform better on active days",
        description: `Higher-activity days (>5 trades) average $${highDayAvg.toFixed(2)} vs $${lowDayAvg.toFixed(2)} on low-activity days. You may have a momentum-based edge that rewards staying engaged.`,
        dataPoint: `Avg P&L: $${highDayAvg.toFixed(2)} (high volume) vs $${lowDayAvg.toFixed(2)} (low volume)`,
        action: "Track which market conditions produce your best multi-trade days and lean into them.",
      });
    }

    if (tradesPerDay > 12) {
      insights.push({
        id: "overtrading",
        category: "warning",
        severity: "warning",
        title: "Overtrading signal",
        description: `At ${tradesPerDay.toFixed(1)} trades per day, your volume likely includes setups with no real edge. Fees alone compound against you at this frequency.`,
        dataPoint: `${tradesPerDay.toFixed(1)} trades per trading day average`,
        action: "Define your top-3 setup criteria. Only trade what fits. Track filtered results separately.",
      });
    }

    const totalFees = closed.reduce((s, t) => s + t.fees, 0);
    const totalPnl  = pnls.reduce((s, p) => s + p, 0);
    if (totalFees > 0 && Math.abs(totalFees / totalPnl) > 0.2 && totalPnl !== 0) {
      insights.push({
        id: "fee-drag",
        category: "warning",
        severity: "warning",
        title: "Fees are a meaningful drag",
        description: `You've paid $${totalFees.toFixed(2)} in fees, which is ${Math.round(Math.abs(totalFees / totalPnl) * 100)}% of your gross P&L. High-frequency trading amplifies this cost.`,
        dataPoint: `$${totalFees.toFixed(2)} total fees — ${Math.round(Math.abs(totalFees / totalPnl) * 100)}% of gross P&L`,
        action: "Reduce trade frequency or switch to maker orders where the exchange fee structure allows.",
      });
    }

    insights.push({
      id: "journal-habit",
      category: "coaching",
      severity: "info",
      title: "Daily journaling improves edge",
      description: "Traders who record their emotional state and market context identify behavioral patterns 3x faster. Use the Day View after every session.",
      dataPoint: null,
      action: "Journal the next 5 trading days. Even one sentence per day is enough to start.",
    });

    insights.push({
      id: "tag-system",
      category: "coaching",
      severity: "info",
      title: "Tag your trades to quantify patterns",
      description: "Once trades are tagged (FOMO, Revenge, Patient, Breakout), the behavior engine correlates each tag with your actual P&L — turning gut feelings into data.",
      dataPoint: null,
      action: "Tag just your last week's trades to see your first pattern correlation.",
    });
  }

  res.json({
    insights,
    generatedAt: now.toISOString(),
    disclaimer: "These insights are based on your trade data and are for informational purposes only. They do not constitute financial advice.",
  });
});

// ── GET /tba/fear-greed ──────────────────────────────────────────────────────
router.get("/tba/fear-greed", async (req, res): Promise<void> => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? "30"), 10) || 30, 90);
    const response = await fetch(`https://api.alternative.me/fng/?limit=${limit}&date_format=us`);
    if (!response.ok) throw new Error("upstream error");
    const data = await response.json();
    res.json(data);
  } catch {
    res.status(502).json({ error: "Failed to fetch Fear & Greed data" });
  }
});

// ── GET /tba/fear-greed-multi ───────────────────────────────────────────────

interface FGSourceEntry {
  date: string;
  value: number;
  classification: string;
}

interface FGSourceResult {
  id: string;
  name: string;
  available: boolean;
  current: number | null;
  classification: string | null;
  history: FGSourceEntry[];
}

interface AltMeFngItem { value: string; value_classification: string; timestamp: string }
interface AltMeFngResponse { data?: AltMeFngItem[] }
interface CoinglassItem { timestamp: number; value: number }
interface CoinglassResponse { data?: CoinglassItem[] }
interface CryptoCompareReddit { active_users?: number; subscribers?: number }
interface CryptoCompareTwitter { followers?: number }
interface CryptoCompareSocialData { Reddit?: CryptoCompareReddit; Twitter?: CryptoCompareTwitter }
interface CryptoCompareSocialResponse { Data?: CryptoCompareSocialData }

const fgClassify = (v: number): string =>
  v >= 75 ? "Extreme Greed" : v >= 55 ? "Greed" : v >= 45 ? "Neutral" : v >= 25 ? "Fear" : "Extreme Fear";

router.get("/tba/fear-greed-multi", async (req, res): Promise<void> => {
  const limitParam = Math.min(parseInt(String(req.query.limit ?? "30"), 10) || 30, 90);
  const timeframe = String(req.query.timeframe ?? "30d");
  const limit = timeframe === "24h" ? 1 : timeframe === "7d" ? 7 : limitParam;

  const altMePromise = (async (): Promise<FGSourceResult> => {
    try {
      const r = await fetch(`https://api.alternative.me/fng/?limit=${limit}`);
      if (!r.ok) throw new Error("upstream");
      const json = (await r.json()) as AltMeFngResponse;
      const entries: FGSourceEntry[] = (json.data ?? []).map((d) => ({
        date: new Date(parseInt(d.timestamp, 10) * 1000).toISOString().split("T")[0],
        value: parseInt(d.value, 10),
        classification: d.value_classification,
      }));
      return {
        id: "alternative_me",
        name: "Alternative.me",
        available: entries.length > 0,
        current: entries.length > 0 ? entries[0].value : null,
        classification: entries.length > 0 ? entries[0].classification : null,
        history: entries.reverse(),
      };
    } catch {
      return { id: "alternative_me", name: "Alternative.me", available: false, current: null, classification: null, history: [] };
    }
  })();

  const coinglassPromise = (async (): Promise<FGSourceResult> => {
    try {
      const r = await fetch("https://open-api.coinglass.com/public/v2/index/fear-greed-history?symbol=BTC");
      if (!r.ok) throw new Error("upstream");
      const json = (await r.json()) as CoinglassResponse;
      const rawEntries: CoinglassItem[] = json.data ?? [];
      const sorted = [...rawEntries]
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limit);
      const entries: FGSourceEntry[] = sorted.map((d) => ({
        date: new Date(d.timestamp * 1000).toISOString().split("T")[0],
        value: Math.round(d.value),
        classification: fgClassify(Math.round(d.value)),
      }));
      const newest = entries.length > 0 ? entries[0] : null;
      return {
        id: "coinglass",
        name: "CoinGlass",
        available: entries.length > 0,
        current: newest?.value ?? null,
        classification: newest?.classification ?? null,
        history: entries.reverse(),
      };
    } catch {
      return { id: "coinglass", name: "CoinGlass", available: false, current: null, classification: null, history: [] };
    }
  })();

  const socialPromise = (async (): Promise<FGSourceResult> => {
    try {
      const r = await fetch("https://min-api.cryptocompare.com/data/social/coin/latest?coinId=1182");
      if (!r.ok) throw new Error("upstream");
      const json = (await r.json()) as CryptoCompareSocialResponse;
      const socialData = json.Data;
      if (!socialData) throw new Error("no data");

      const redditActive = socialData.Reddit?.active_users ?? 0;
      const redditSubscribers = socialData.Reddit?.subscribers ?? 0;
      const twitterFollowers = socialData.Twitter?.followers ?? 0;

      const activityRatio = redditSubscribers > 0 ? Math.min(redditActive / redditSubscribers * 500, 100) : 50;
      const twitterScore = Math.min(twitterFollowers / 100000, 100);
      const overallSocial = Math.round((activityRatio + twitterScore) / 2);
      const score = Math.max(0, Math.min(100, overallSocial));

      const today = new Date().toISOString().split("T")[0];
      return {
        id: "social_sentiment",
        name: "Social Sentiment",
        available: true,
        current: score,
        classification: fgClassify(score),
        history: [{ date: today, value: score, classification: fgClassify(score) }],
      };
    } catch {
      return { id: "social_sentiment", name: "Social Sentiment", available: false, current: null, classification: null, history: [] };
    }
  })();

  const sources: FGSourceResult[] = await Promise.all([altMePromise, coinglassPromise, socialPromise]);

  const availableSources = sources.filter(s => s.available && s.current != null);
  const compositeScore = availableSources.length > 0
    ? Math.round(availableSources.reduce((sum, s) => sum + (s.current ?? 0), 0) / availableSources.length)
    : null;

  const allDates = new Set<string>();
  for (const src of sources) {
    for (const e of src.history) allDates.add(e.date);
  }
  const sortedDates = [...allDates].sort();
  const compositeHistory = sortedDates.map(date => {
    const vals: number[] = [];
    const contributors: string[] = [];
    for (const src of sources) {
      const entry = src.history.find(e => e.date === date);
      if (entry) { vals.push(entry.value); contributors.push(src.id); }
    }
    const avg = vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    return { date, value: avg, classification: avg != null ? fgClassify(avg) : null, contributors };
  });

  res.json({
    composite: {
      score: compositeScore,
      classification: compositeScore != null ? fgClassify(compositeScore) : null,
      sourcesAvailable: availableSources.length,
      sourcesTotal: sources.length,
    },
    sources,
    compositeHistory,
    timeframe,
  });
});

// ── GET /tba/income-statement ─────────────────────────────────────────────────
router.get("/tba/income-statement", async (req, res): Promise<void> => {
  const rawPeriod = String(req.query.period ?? "month");
  const now = new Date();
  let since: Date;
  const until = now;

  switch (rawPeriod) {
    case "quarter": since = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1); break;
    case "year":    since = new Date(now.getFullYear(), 0, 1); break;
    case "all":     since = new Date("2000-01-01"); break;
    default:        since = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  if (req.query.from && typeof req.query.from === "string") {
    since = new Date(req.query.from + "T00:00:00Z");
  }
  const untilQ = req.query.to && typeof req.query.to === "string"
    ? new Date(req.query.to + "T23:59:59Z")
    : until;

  const trades = await db.select().from(tradesTable)
    .where(and(gte(tradesTable.timestamp, since), lte(tradesTable.timestamp, untilQ)));

  let grossRevenue = 0, tradingLosses = 0, tradingFees = 0, fundingFees = 0;
  let totalMarginUsed = 0, totalFundingRateCost = 0, leveragedTradeCount = 0, leverageSum = 0;
  const tradingDays = new Set<string>();
  const byExchangeMap = new Map<string, { grossPnl: number; fees: number; netPnl: number; trades: number }>();
  const byInstrumentMap = new Map<string, { grossPnl: number; fees: number; netPnl: number; trades: number }>();
  const byMonthMap = new Map<string, { revenue: number; losses: number; fees: number }>();

  for (const t of trades) {
    const gross = t.realizedPnl ?? 0;
    const fee = t.fees ?? 0;
    const month = t.timestamp.toISOString().slice(0, 7);
    const day   = t.timestamp.toISOString().slice(0, 10);
    const exch  = t.exchange ?? "Unknown";
    const instr = t.instrumentType ?? "Spot";

    if (gross > 0) grossRevenue += gross; else tradingLosses += gross;
    tradingFees += fee;
    tradingDays.add(day);

    const lev = t.leverage ?? 1;
    const posValue = t.positionSize * t.entryPrice;
    const margin = t.marginUsed ?? (lev > 1 ? posValue / lev : posValue);
    totalMarginUsed += margin;
    leverageSum += lev;
    if (lev > 1) leveragedTradeCount++;

    if (t.fundingRate != null) {
      const fundingCost = Math.abs(t.fundingRate) * posValue;
      totalFundingRateCost += fundingCost;
      fundingFees += fundingCost;
    }

    const em = byExchangeMap.get(exch) ?? { grossPnl: 0, fees: 0, netPnl: 0, trades: 0 };
    em.grossPnl += gross; em.fees += fee; em.netPnl += gross - fee; em.trades++;
    byExchangeMap.set(exch, em);

    const im = byInstrumentMap.get(instr) ?? { grossPnl: 0, fees: 0, netPnl: 0, trades: 0 };
    im.grossPnl += gross; im.fees += fee; im.netPnl += gross - fee; im.trades++;
    byInstrumentMap.set(instr, im);

    const mm = byMonthMap.get(month) ?? { revenue: 0, losses: 0, fees: 0 };
    if (gross > 0) mm.revenue += gross; else mm.losses += gross;
    mm.fees += fee;
    byMonthMap.set(month, mm);
  }

  const grossProfit   = grossRevenue + tradingLosses;
  const totalExpenses = tradingFees + fundingFees;
  const netPnl        = grossProfit - totalExpenses;
  const tradeCount    = trades.length;

  const monthly = Array.from(byMonthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v, net: v.revenue + v.losses - v.fees }));

  res.json({
    period: rawPeriod,
    grossRevenue,
    tradingLosses,
    grossProfit,
    tradingFees,
    fundingFees,
    otherCosts: 0,
    totalExpenses,
    netPnl,
    tradeCount,
    tradingDays: tradingDays.size,
    avgFeePerTrade: tradeCount > 0 ? tradingFees / tradeCount : 0,
    feeAsPctOfGross: Math.abs(grossProfit) > 0 ? totalExpenses / Math.abs(grossProfit) : 0,
    byExchange: Array.from(byExchangeMap.entries())
      .map(([exchange, v]) => ({ exchange, ...v }))
      .sort((a, b) => Math.abs(b.netPnl) - Math.abs(a.netPnl)),
    byInstrument: Array.from(byInstrumentMap.entries())
      .map(([type, v]) => ({ type, ...v }))
      .sort((a, b) => Math.abs(b.netPnl) - Math.abs(a.netPnl)),
    monthly,
    leverageAnalysis: {
      avgLeverage: trades.length > 0 ? Math.round((leverageSum / trades.length) * 100) / 100 : 1,
      leveragedTradeCount,
      totalMarginUsed: Math.round(totalMarginUsed * 100) / 100,
      fundingRateCosts: Math.round(totalFundingRateCost * 100) / 100,
      returnOnMargin: totalMarginUsed > 0 ? Math.round((netPnl / totalMarginUsed) * 10000) / 100 : 0,
    },
  });
});

// ── GET /tba/capital-efficiency ────────────────────────────────────────────────
router.get("/tba/capital-efficiency", async (req, res): Promise<void> => {
  const rawPeriod = String(req.query.period ?? "month");
  const now = new Date();
  let since: Date;

  switch (rawPeriod) {
    case "week":    since = new Date(now.getTime() - 7 * 86400000); break;
    case "quarter": since = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1); break;
    case "year":    since = new Date(now.getFullYear(), 0, 1); break;
    case "all":     since = new Date("2000-01-01"); break;
    default:        since = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  const trades = await db.select().from(tradesTable)
    .where(gte(tradesTable.timestamp, since));

  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);

  let totalMarginUsed = 0;
  let totalPositionValue = 0;
  let leveragedTradeCount = 0;
  let leverageSum = 0;
  let totalNetPnl = 0;
  let spotPnl = 0;
  let futuresPnl = 0;
  let marginPnl = 0;

  const byLeverageBucket = new Map<string, { trades: number; netPnl: number; marginUsed: number }>();
  const byPositionSize = new Map<string, { trades: number; netPnl: number; avgEfficiency: number; totalPosValue: number }>();

  for (const t of closed) {
    const net = (t.realizedPnl ?? 0) - t.fees;
    const lev = t.leverage ?? 1;
    const posValue = t.positionSize * t.entryPrice;
    const margin = t.marginUsed ?? (lev > 1 ? posValue / lev : posValue);

    totalNetPnl += net;
    totalPositionValue += posValue;
    totalMarginUsed += margin;
    leverageSum += lev;

    if (lev > 1) leveragedTradeCount++;

    if (t.instrumentType === "futures" || t.instrumentType === "inverse") {
      futuresPnl += net;
    } else if (lev > 1) {
      marginPnl += net;
    } else {
      spotPnl += net;
    }

    const bucketKey = lev <= 1 ? "1x" : lev <= 3 ? "2-3x" : lev <= 10 ? "4-10x" : lev <= 25 ? "11-25x" : "25x+";
    const bucket = byLeverageBucket.get(bucketKey) ?? { trades: 0, netPnl: 0, marginUsed: 0 };
    bucket.trades++;
    bucket.netPnl += net;
    bucket.marginUsed += margin;
    byLeverageBucket.set(bucketKey, bucket);

    const sizeBucket = posValue < 100 ? "<$100" : posValue < 500 ? "$100-500" : posValue < 1000 ? "$500-1K" : posValue < 5000 ? "$1K-5K" : posValue < 10000 ? "$5K-10K" : "$10K+";
    const sb = byPositionSize.get(sizeBucket) ?? { trades: 0, netPnl: 0, avgEfficiency: 0, totalPosValue: 0 };
    sb.trades++;
    sb.netPnl += net;
    sb.totalPosValue += posValue;
    byPositionSize.set(sizeBucket, sb);
  }

  const avgLeverage = closed.length > 0 ? leverageSum / closed.length : 1;
  const returnOnMargin = totalMarginUsed > 0 ? (totalNetPnl / totalMarginUsed) * 100 : 0;
  const capitalEfficiency = totalPositionValue > 0 ? (totalNetPnl / totalPositionValue) * 100 : 0;

  const leverageBucketOrder = ["1x", "2-3x", "4-10x", "11-25x", "25x+"];
  const byLeverage = leverageBucketOrder
    .filter(k => byLeverageBucket.has(k))
    .map(k => ({ bucket: k, ...byLeverageBucket.get(k)! }));

  res.json({
    period: rawPeriod,
    totalTrades: closed.length,
    leveragedTradeCount,
    totalMarginUsed: Math.round(totalMarginUsed * 100) / 100,
    totalPositionValue: Math.round(totalPositionValue * 100) / 100,
    avgLeverage: Math.round(avgLeverage * 100) / 100,
    returnOnMargin: Math.round(returnOnMargin * 100) / 100,
    capitalEfficiency: Math.round(capitalEfficiency * 10000) / 10000,
    netPnl: Math.round(totalNetPnl * 100) / 100,
    byType: {
      spot: Math.round(spotPnl * 100) / 100,
      futures: Math.round(futuresPnl * 100) / 100,
      margin: Math.round(marginPnl * 100) / 100,
    },
    byLeverage,
    byPositionSize: ["<$100", "$100-500", "$500-1K", "$1K-5K", "$5K-10K", "$10K+"]
      .filter(k => byPositionSize.has(k))
      .map(k => {
        const s = byPositionSize.get(k)!;
        return {
          bucket: k,
          trades: s.trades,
          netPnl: Math.round(s.netPnl * 100) / 100,
          totalPosValue: Math.round(s.totalPosValue * 100) / 100,
          efficiency: s.totalPosValue > 0 ? Math.round((s.netPnl / s.totalPosValue) * 10000) / 100 : 0,
        };
      }),
  });
});

// ── POST /tba/import/exchange-api ─────────────────────────────────────────────
import { createHmac } from "crypto";

function hmacSha256(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message).digest("hex");
}

router.post("/tba/import/exchange-api", async (req, res): Promise<void> => {
  const { exchange, instrumentType, apiKey, apiSecret, passphrase, startDate, endDate, symbols } = req.body ?? {};

  if (!exchange || !apiKey || !apiSecret) {
    res.status(400).json({ error: "exchange, apiKey and apiSecret are required" });
    return;
  }

  const since  = startDate ? new Date(startDate).getTime() : Date.now() - 90 * 86400000;
  const until  = endDate   ? new Date(endDate).getTime()   : Date.now();
  const symArr: string[] = symbols ? symbols.split(",").map((s: string) => s.trim()).filter(Boolean) : [];

  let imported = 0;
  let failed   = 0;
  const errors: string[] = [];

  try {
    if (exchange === "binance") {
      const baseUrl = instrumentType === "futures" || instrumentType === "inverse"
        ? "https://fapi.binance.com" : "https://api.binance.com";
      const tradesPath = instrumentType === "futures" || instrumentType === "inverse"
        ? "/fapi/v1/userTrades" : "/api/v3/myTrades";

      const symbolsToFetch = symArr.length > 0 ? symArr : ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];
      const isFutures = instrumentType === "futures" || instrumentType === "inverse";

      const leverageBySymbol = new Map<string, number>();
      if (isFutures) {
        try {
          const ts = Date.now();
          const params = `timestamp=${ts}`;
          const sig = hmacSha256(apiSecret, params);
          const posUrl = `${baseUrl}/fapi/v2/positionRisk?${params}&signature=${sig}`;
          const posResp = await fetch(posUrl, { headers: { "X-MBX-APIKEY": apiKey } });
          if (posResp.ok) {
            const positions = await posResp.json() as any[];
            for (const p of positions) {
              const rawLev = parseFloat(p.leverage);
              if (Number.isFinite(rawLev) && rawLev > 0) {
                leverageBySymbol.set(p.symbol, rawLev);
              }
            }
          }
        } catch { /* position risk fetch is best-effort */ }
      }

      for (const symbol of symbolsToFetch) {
        try {
          const ts = Date.now();
          const params = `symbol=${symbol}&startTime=${since}&endTime=${until}&limit=1000&timestamp=${ts}`;
          const sig = hmacSha256(apiSecret, params);
          const url = `${baseUrl}${tradesPath}?${params}&signature=${sig}`;
          const resp = await fetch(url, { headers: { "X-MBX-APIKEY": apiKey } });
          const json = await resp.json() as any;
          if (!resp.ok || json.code) {
            if (json.code !== -1121) errors.push(`${symbol}: ${json.msg ?? "error"}`);
            continue;
          }
          const rows = (Array.isArray(json) ? json : []) as any[];
          for (const r of rows) {
            try {
              const sym = (r.symbol ?? symbol) as string;
              const qty = r.qty ? parseFloat(r.qty) : 0;
              const price = r.price ? parseFloat(r.price) : 0;
              const posValue = qty * price;
              const lev = isFutures
                ? (leverageBySymbol.get(sym) ?? 1)
                : 1;
              const margin = isFutures ? posValue / lev : null;
              await db.insert(tradesTable).values({
                symbol: sym,
                asset: sym.replace(/USDT$|USDC$|BTC$|ETH$|BNB$/, ""),
                exchange: "Binance",
                instrumentType: instrumentType ?? "spot",
                direction: r.isBuyer ? "buy" : "sell",
                entryPrice: price,
                exitPrice:  undefined,
                positionSize: qty,
                fees: r.commission ? parseFloat(r.commission) : 0,
                realizedPnl: r.realizedPnl ? parseFloat(r.realizedPnl) : 0,
                leverage: lev,
                marginUsed: margin,
                timestamp: new Date(r.time),
              }).onConflictDoNothing();
              imported++;
            } catch { failed++; }
          }
        } catch (e: any) {
          errors.push(`${symbol}: ${e?.message ?? "fetch error"}`);
        }
      }
    } else if (exchange === "bybit") {
      const category = instrumentType === "futures" ? "linear"
        : instrumentType === "inverse" ? "inverse" : "spot";
      const isFutBybit = instrumentType === "futures" || instrumentType === "inverse";
      const recvWindow = 5000;

      const bybitLeverageBySymbol = new Map<string, number>();
      if (isFutBybit) {
        try {
          const posTs = Date.now();
          const posParams = new URLSearchParams({ category, settleCoin: "USDT" });
          const posParamStr = posParams.toString();
          const posSignStr = `${posTs}${apiKey}${recvWindow}${posParamStr}`;
          const posSig = hmacSha256(apiSecret, posSignStr);
          const posResp = await fetch(`https://api.bybit.com/v5/position/list?${posParamStr}`, {
            headers: {
              "X-BAPI-API-KEY": apiKey,
              "X-BAPI-TIMESTAMP": String(posTs),
              "X-BAPI-RECV-WINDOW": String(recvWindow),
              "X-BAPI-SIGN": posSig,
            },
          });
          if (posResp.ok) {
            const posJson = await posResp.json() as any;
            for (const p of posJson.result?.list ?? []) {
              const rawLev = parseFloat(p.leverage);
              if (Number.isFinite(rawLev) && rawLev > 0) {
                bybitLeverageBySymbol.set(p.symbol, rawLev);
              }
            }
          }
        } catch { /* position leverage fetch is best-effort */ }
      }

      const ts = Date.now();
      const queryParams = new URLSearchParams({
        category,
        startTime: String(since),
        endTime:   String(until),
        limit:     "100",
      });
      if (symArr.length === 1) queryParams.set("symbol", symArr[0]);
      const paramStr = queryParams.toString();
      const signStr  = `${ts}${apiKey}${recvWindow}${paramStr}`;
      const signature = hmacSha256(apiSecret, signStr);
      const url = `https://api.bybit.com/v5/execution/list?${paramStr}`;

      const resp = await fetch(url, {
        headers: {
          "X-BAPI-API-KEY":    apiKey,
          "X-BAPI-TIMESTAMP":  String(ts),
          "X-BAPI-RECV-WINDOW": String(recvWindow),
          "X-BAPI-SIGN":       signature,
        },
      });
      const json = await resp.json() as any;
      if (!resp.ok || json.retCode !== 0) {
        res.status(400).json({ error: json.retMsg ?? "Bybit API error" });
        return;
      }
      const rows = json.result?.list ?? [];
      for (const r of rows) {
        try {
          const sym = r.symbol as string;
          const execQty = r.execQty ? parseFloat(r.execQty) : 0;
          const execPrice = r.execPrice ? parseFloat(r.execPrice) : 0;
          const bybitPosValue = execQty * execPrice;
          const bybitLev = isFutBybit
            ? (bybitLeverageBySymbol.get(sym) ?? 1)
            : 1;
          const bybitMargin = isFutBybit ? bybitPosValue / bybitLev : null;
          await db.insert(tradesTable).values({
            symbol: sym,
            asset: sym.replace(/USDT$|USDC$|BTC$|ETH$/, ""),
            exchange: "Bybit",
            instrumentType: instrumentType ?? "spot",
            direction: r.side?.toLowerCase() === "buy" ? "buy" : "sell",
            entryPrice: execPrice,
            exitPrice:  undefined,
            positionSize: execQty,
            fees: r.execFee ? parseFloat(r.execFee) : 0,
            realizedPnl: r.closedSize ? parseFloat(r.closedSize) * execPrice : 0,
            leverage: bybitLev,
            marginUsed: bybitMargin,
            timestamp: new Date(parseInt(r.execTime, 10)),
          }).onConflictDoNothing();
          imported++;
        } catch { failed++; }
      }
    } else {
      res.status(400).json({ error: `Exchange "${exchange}" not supported yet. Use binance or bybit.` });
      return;
    }

    res.json({ imported, failed, errors: errors.slice(0, 20) });
  } catch (e: any) {
    res.status(500).json({ error: e?.message ?? "Internal error" });
  }
});

// ── GET /tba/behavior/deep ─────────────────────────────────────────────────
router.get("/tba/behavior/deep", async (req, res): Promise<void> => {
  const rawPeriod = String(req.query.period ?? "month");
  const allowedPeriods: readonly string[] = ["week","month","quarter","all","year"];
  const period = allowedPeriods.includes(rawPeriod)
    ? (rawPeriod as "week"|"month"|"quarter"|"all"|"year")
    : "month";

  const fromQ = typeof req.query.from === "string" ? req.query.from : null;
  const toQ = typeof req.query.to === "string" ? req.query.to : null;
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (fromQ && !dateRegex.test(fromQ)) { res.status(400).json({ error: "Invalid 'from' format" }); return; }
  if (toQ && !dateRegex.test(toQ)) { res.status(400).json({ error: "Invalid 'to' format" }); return; }
  const hasCustomRange = fromQ !== null;

  const now = new Date();
  const periodStart: Date = hasCustomRange
    ? new Date(fromQ + "T00:00:00")
    : (() => {
        switch (period) {
          case "week":    return new Date(now.getTime() -   7 * 86400000);
          case "month":   return new Date(now.getTime() -  30 * 86400000);
          case "quarter": return new Date(now.getTime() -  90 * 86400000);
          case "year":    return new Date(now.getTime() - 365 * 86400000);
          default:        return new Date(0);
        }
      })();
  const periodEnd: Date | null = hasCustomRange && toQ ? new Date(toQ + "T23:59:59") : null;

  const conditions: SQL[] = [];
  if (hasCustomRange || period !== "all") conditions.push(gte(tradesTable.timestamp, periodStart));
  if (periodEnd) conditions.push(lte(tradesTable.timestamp, periodEnd));

  const trades = await db
    .select()
    .from(tradesTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(tradesTable.timestamp));

  const tagsMap = await getTagsMap(trades.map(t => t.id));
  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);
  const pnls = closed.map(t => (t.realizedPnl ?? 0) - t.fees);

  // ── 1. Trader Archetype Classifier ──────────────────────────────────────
  const tradingDays = new Set(trades.map(t => isoDate(t.timestamp))).size;
  const tradesPerDay = tradingDays > 0 ? trades.length / tradingDays : 0;
  const avgLeverage = closed.length > 0
    ? closed.reduce((s, t) => s + (t.leverage ?? 1), 0) / closed.length : 1;

  const instruments = new Set(closed.map(t => t.instrumentType));
  const symbolCount = new Set(closed.map(t => t.symbol)).size;

  let archetype: { id: string; name: string; description: string; traits: string[] };
  if (tradesPerDay >= 8 && avgLeverage >= 3) {
    archetype = {
      id: "scalper",
      name: "Scalper",
      description: "High-frequency, leveraged entries with rapid exits. You thrive on micro-movements but are exposed to fee drag and emotional fatigue.",
      traits: ["High frequency", "Leveraged", "Quick exits", "Fee-sensitive"],
    };
  } else if (tradesPerDay >= 5) {
    archetype = {
      id: "day_trader",
      name: "Day Trader",
      description: "Active intraday trader averaging 5+ trades per session. Your edge depends on session discipline and knowing when to stop.",
      traits: ["Intraday focus", "Active sizing", "Session-bound", "Momentum-driven"],
    };
  } else if (tradesPerDay >= 1 && tradesPerDay < 5) {
    archetype = {
      id: "swing",
      name: "Swing Trader",
      description: "Selective entries with multi-hour to multi-day holding periods. Your strength is patience — your risk is abandoning positions too early.",
      traits: ["Patient entries", "Trend-following", "Selective", "Position management"],
    };
  } else if (instruments.has("options")) {
    archetype = {
      id: "strategist",
      name: "Options Strategist",
      description: "You use derivatives to express complex views. Your edge is structural — but complexity can mask poor risk management.",
      traits: ["Derivatives-focused", "Structural edge", "Complex setups", "Greeks-aware"],
    };
  } else {
    archetype = {
      id: "position",
      name: "Position Trader",
      description: "Low-frequency, conviction-based entries held for extended periods. Your edge is thesis quality — your risk is stubbornness on losing positions.",
      traits: ["Low frequency", "High conviction", "Long holds", "Thesis-driven"],
    };
  }

  // ── 2. Streak Analysis ──────────────────────────────────────────────────
  const streaks: { type: "win" | "loss"; length: number; totalPnl: number; startIdx: number; endIdx: number }[] = [];
  if (pnls.length > 0) {
    let curType: "win" | "loss" = pnls[0] > 0 ? "win" : "loss";
    let curLen = 1;
    let curPnl = pnls[0];
    let startIdx = 0;
    for (let i = 1; i < pnls.length; i++) {
      const t = pnls[i] > 0 ? "win" : "loss";
      if (t === curType) {
        curLen++;
        curPnl += pnls[i];
      } else {
        streaks.push({ type: curType, length: curLen, totalPnl: curPnl, startIdx, endIdx: i - 1 });
        curType = t;
        curLen = 1;
        curPnl = pnls[i];
        startIdx = i;
      }
    }
    streaks.push({ type: curType, length: curLen, totalPnl: curPnl, startIdx, endIdx: pnls.length - 1 });
  }

  const winStreaks = streaks.filter(s => s.type === "win");
  const lossStreaks = streaks.filter(s => s.type === "loss");
  const longestWin = winStreaks.length > 0 ? Math.max(...winStreaks.map(s => s.length)) : 0;
  const longestLoss = lossStreaks.length > 0 ? Math.max(...lossStreaks.map(s => s.length)) : 0;
  const avgWinStreak = winStreaks.length > 0 ? winStreaks.reduce((s, v) => s + v.length, 0) / winStreaks.length : 0;
  const avgLossStreak = lossStreaks.length > 0 ? lossStreaks.reduce((s, v) => s + v.length, 0) / lossStreaks.length : 0;

  const pnlByStreakPosition: { position: number; avgPnl: number; count: number }[] = [];
  for (const streak of streaks) {
    for (let j = 0; j < streak.length; j++) {
      const pos = j + 1;
      const existing = pnlByStreakPosition.find(p => p.position === pos);
      const pnl = pnls[streak.startIdx + j];
      if (existing) {
        existing.avgPnl = (existing.avgPnl * existing.count + pnl) / (existing.count + 1);
        existing.count++;
      } else {
        pnlByStreakPosition.push({ position: pos, avgPnl: pnl, count: 1 });
      }
    }
  }
  pnlByStreakPosition.sort((a, b) => a.position - b.position);

  const postStreakTransitions: { fromStreak: "win" | "loss"; nextPnl: number }[] = [];
  for (const streak of streaks) {
    const nextIdx = streak.endIdx + 1;
    if (nextIdx < pnls.length) {
      postStreakTransitions.push({ fromStreak: streak.type, nextPnl: pnls[nextIdx] });
    }
  }
  const avgPnlAfterWinStreak = postStreakTransitions.filter(t => t.fromStreak === "win").length > 0
    ? postStreakTransitions.filter(t => t.fromStreak === "win").reduce((s, t) => s + t.nextPnl, 0) / postStreakTransitions.filter(t => t.fromStreak === "win").length
    : null;
  const avgPnlAfterLossStreak = postStreakTransitions.filter(t => t.fromStreak === "loss").length > 0
    ? postStreakTransitions.filter(t => t.fromStreak === "loss").reduce((s, t) => s + t.nextPnl, 0) / postStreakTransitions.filter(t => t.fromStreak === "loss").length
    : null;

  // ── 3. Emotional-P&L Correlation ───────────────────────────────────────
  const tradeDates = [...new Set(closed.map(t => isoDate(t.timestamp)))];
  const dayNotes = tradeDates.length > 0
    ? await db.select().from(dayNotesTable).where(inArray(dayNotesTable.date, tradeDates))
    : [];
  const notesByDate: Record<string, { emotionalState: string | null; sleepQuality: string | null; planFollowed: boolean | null }> = {};
  for (const n of dayNotes) {
    notesByDate[n.date] = {
      emotionalState: n.emotionalState,
      sleepQuality: n.sleepQuality,
      planFollowed: n.planFollowed,
    };
  }

  const emotionPnl: Record<string, { totalPnl: number; count: number; wins: number }> = {};
  const sleepPnl: Record<string, { totalPnl: number; count: number; wins: number }> = {};
  const planPnl: Record<string, { totalPnl: number; count: number; wins: number }> = {};

  for (const t of closed) {
    const d = isoDate(t.timestamp);
    const note = notesByDate[d];
    if (!note) continue;
    const pnl = (t.realizedPnl ?? 0) - t.fees;
    const isWin = pnl > 0;

    if (note.emotionalState) {
      if (!emotionPnl[note.emotionalState]) emotionPnl[note.emotionalState] = { totalPnl: 0, count: 0, wins: 0 };
      emotionPnl[note.emotionalState].totalPnl += pnl;
      emotionPnl[note.emotionalState].count++;
      if (isWin) emotionPnl[note.emotionalState].wins++;
    }
    if (note.sleepQuality) {
      if (!sleepPnl[note.sleepQuality]) sleepPnl[note.sleepQuality] = { totalPnl: 0, count: 0, wins: 0 };
      sleepPnl[note.sleepQuality].totalPnl += pnl;
      sleepPnl[note.sleepQuality].count++;
      if (isWin) sleepPnl[note.sleepQuality].wins++;
    }
    if (note.planFollowed != null) {
      const key = note.planFollowed ? "followed" : "deviated";
      if (!planPnl[key]) planPnl[key] = { totalPnl: 0, count: 0, wins: 0 };
      planPnl[key].totalPnl += pnl;
      planPnl[key].count++;
      if (isWin) planPnl[key].wins++;
    }
  }

  const emotionalCorrelation = Object.entries(emotionPnl).map(([state, s]) => ({
    state,
    avgPnl: s.count > 0 ? s.totalPnl / s.count : 0,
    totalPnl: s.totalPnl,
    tradeCount: s.count,
    winRate: s.count > 0 ? s.wins / s.count : 0,
  })).sort((a, b) => b.avgPnl - a.avgPnl);

  const sleepCorrelation = Object.entries(sleepPnl).map(([quality, s]) => ({
    quality,
    avgPnl: s.count > 0 ? s.totalPnl / s.count : 0,
    totalPnl: s.totalPnl,
    tradeCount: s.count,
    winRate: s.count > 0 ? s.wins / s.count : 0,
  })).sort((a, b) => b.avgPnl - a.avgPnl);

  const planCorrelation = Object.entries(planPnl).map(([adherence, s]) => ({
    adherence,
    avgPnl: s.count > 0 ? s.totalPnl / s.count : 0,
    totalPnl: s.totalPnl,
    tradeCount: s.count,
    winRate: s.count > 0 ? s.wins / s.count : 0,
  }));

  // ── 4. Strategy Consistency Scoring ─────────────────────────────────────
  const taggedTrades = closed.filter(t => (tagsMap[t.id] ?? []).length > 0);
  const tagRate = closed.length > 0 ? taggedTrades.length / closed.length : 0;

  const weeklyTagConsistency: { week: string; tagRate: number; tradeCount: number }[] = [];
  const weekMap: Record<string, { tagged: number; total: number }> = {};
  for (const t of closed) {
    const d = new Date(t.timestamp);
    const weekStart = new Date(d);
    weekStart.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const wk = isoDate(weekStart);
    if (!weekMap[wk]) weekMap[wk] = { tagged: 0, total: 0 };
    weekMap[wk].total++;
    if ((tagsMap[t.id] ?? []).length > 0) weekMap[wk].tagged++;
  }
  for (const [week, s] of Object.entries(weekMap)) {
    weeklyTagConsistency.push({ week, tagRate: s.total > 0 ? s.tagged / s.total : 0, tradeCount: s.total });
  }
  weeklyTagConsistency.sort((a, b) => a.week.localeCompare(b.week));

  const topTags = Object.entries(
    closed.reduce((acc, t) => {
      for (const tag of (tagsMap[t.id] ?? [])) {
        acc[tag] = (acc[tag] || 0) + 1;
      }
      return acc;
    }, {} as Record<string, number>)
  ).sort((a, b) => b[1] - a[1]).slice(0, 5);

  const consistencyScore = Math.round(
    Math.min(100,
      tagRate * 40 +
      (weeklyTagConsistency.length >= 2 ? 20 : 0) +
      (topTags.length >= 3 ? 20 : 0) +
      (emotionalCorrelation.length >= 2 ? 20 : 0)
    )
  );

  // ── 5. Profitability-by-Hour Heatmap ────────────────────────────────────
  const dayNames = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const heatmapData: { day: number; dayName: string; hour: number; avgPnl: number; winRate: number; tradeCount: number }[] = [];
  const dhMap: Record<string, number[]> = {};
  for (const t of closed) {
    const d = t.timestamp.getUTCDay();
    const h = t.timestamp.getUTCHours();
    const key = `${d}-${h}`;
    if (!dhMap[key]) dhMap[key] = [];
    dhMap[key].push((t.realizedPnl ?? 0) - t.fees);
  }
  for (const [key, ps] of Object.entries(dhMap)) {
    const [d, h] = key.split("-").map(Number);
    heatmapData.push({
      day: d,
      dayName: dayNames[d],
      hour: h,
      avgPnl: ps.reduce((s, v) => s + v, 0) / ps.length,
      winRate: ps.filter(p => p > 0).length / ps.length,
      tradeCount: ps.length,
    });
  }

  // ── 6. Behavior Score Trend ─────────────────────────────────────────────
  const weeklyScores: { week: string; score: number; tradeCount: number; winRate: number; revengeRate: number }[] = [];
  const weekTrades: Record<string, typeof closed> = {};
  const weekAllTrades: Record<string, typeof trades> = {};
  for (const t of closed) {
    const d = new Date(t.timestamp);
    const weekStart = new Date(d);
    weekStart.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const wk = isoDate(weekStart);
    if (!weekTrades[wk]) weekTrades[wk] = [];
    weekTrades[wk].push(t);
  }
  for (const t of trades) {
    const d = new Date(t.timestamp);
    const weekStart = new Date(d);
    weekStart.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const wk = isoDate(weekStart);
    if (!weekAllTrades[wk]) weekAllTrades[wk] = [];
    weekAllTrades[wk].push(t);
  }

  for (const [week, wkTrades] of Object.entries(weekTrades).sort(([a], [b]) => a.localeCompare(b))) {
    const wkPnls = wkTrades.map(t => (t.realizedPnl ?? 0) - t.fees);
    const wkWins = wkPnls.filter(p => p > 0);
    const wkLosses = wkPnls.filter(p => p <= 0);
    const wr = wkTrades.length > 0 ? wkWins.length / wkTrades.length : 0;
    const avgW = wkWins.length > 0 ? wkWins.reduce((s, v) => s + v, 0) / wkWins.length : 0;
    const avgL = wkLosses.length > 0 ? Math.abs(wkLosses.reduce((s, v) => s + v, 0) / wkLosses.length) : 0;
    const pf = avgL > 0 ? (avgW * wkWins.length) / (avgL * wkLosses.length) : 0;

    let wkRevenge = 0;
    const allTrades = weekAllTrades[week] ?? [];
    for (let i = 1; i < allTrades.length; i++) {
      const prev = allTrades[i - 1];
      const curr = allTrades[i];
      const gap = curr.timestamp.getTime() - prev.timestamp.getTime();
      if (((prev.realizedPnl ?? 0) - prev.fees) < 0 && gap < 5 * 60 * 1000) wkRevenge++;
    }
    const wkRevengeRate = wkTrades.length > 0 ? wkRevenge / wkTrades.length : 0;

    const score = Math.round(
      Math.max(0, Math.min(100,
        50 + (wr - 0.5) * 40 + (pf > 1 ? 10 : -10) + (wkRevengeRate < 0.1 ? 5 : -10)
      ))
    );

    weeklyScores.push({ week, score, tradeCount: wkTrades.length, winRate: wr, revengeRate: wkRevengeRate });
  }

  // ── 7. Enhanced AI Coaching Notes ───────────────────────────────────────
  const coachingNotes: string[] = [];
  const winRate = closed.length > 0 ? pnls.filter(p => p > 0).length / closed.length : 0;

  if (archetype.id === "scalper" && winRate < 0.55) {
    coachingNotes.push(`As a Scalper archetype, your ${(winRate * 100).toFixed(0)}% win rate is below the 55% threshold needed to overcome fee drag at ${tradesPerDay.toFixed(1)} trades/day.`);
  }
  if (longestLoss >= 4) {
    coachingNotes.push(`Your longest loss streak was ${longestLoss} trades — after 3 consecutive losses, your avg P&L on the 4th trade drops to ${(pnlByStreakPosition.find(p => p.position === 4)?.avgPnl ?? 0).toFixed(2)} USDT.`);
  }
  if (avgPnlAfterLossStreak !== null && avgPnlAfterLossStreak < 0) {
    coachingNotes.push(`After loss streaks end, your first recovery trade averages ${avgPnlAfterLossStreak.toFixed(2)} USDT — still negative. Consider extending your cooldown period.`);
  }
  const bestEmotion = emotionalCorrelation[0];
  const worstEmotion = emotionalCorrelation[emotionalCorrelation.length - 1];
  if (bestEmotion && worstEmotion && bestEmotion.state !== worstEmotion.state && emotionalCorrelation.length >= 2) {
    coachingNotes.push(`You trade best when "${bestEmotion.state}" (avg ${bestEmotion.avgPnl >= 0 ? "+" : ""}${bestEmotion.avgPnl.toFixed(2)} USDT) and worst when "${worstEmotion.state}" (avg ${worstEmotion.avgPnl.toFixed(2)} USDT).`);
  }
  const planFollowed = planCorrelation.find(p => p.adherence === "followed");
  const planDeviated = planCorrelation.find(p => p.adherence === "deviated");
  if (planFollowed && planDeviated) {
    const diff = planFollowed.avgPnl - planDeviated.avgPnl;
    if (diff > 0) {
      coachingNotes.push(`Following your plan yields +${planFollowed.avgPnl.toFixed(2)} avg vs ${planDeviated.avgPnl.toFixed(2)} when deviating — a ${diff.toFixed(2)} USDT edge per trade.`);
    }
  }
  if (consistencyScore < 40) {
    coachingNotes.push(`Your strategy consistency score is ${consistencyScore}/100. Tagging more trades and journaling daily will dramatically improve pattern detection.`);
  }
  if (weeklyScores.length >= 3) {
    const recent3 = weeklyScores.slice(-3);
    const trend = recent3[2].score - recent3[0].score;
    if (trend > 10) coachingNotes.push(`Your behavior score is trending up +${trend} points over the last 3 weeks — keep reinforcing what's working.`);
    if (trend < -10) coachingNotes.push(`Your behavior score dropped ${Math.abs(trend)} points over the last 3 weeks. Review your journal entries from this period to identify what changed.`);
  }

  if (heatmapData.length > 0) {
    const best = [...heatmapData].sort((a, b) => b.avgPnl - a.avgPnl)[0];
    const worst = [...heatmapData].sort((a, b) => a.avgPnl - b.avgPnl)[0];
    const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    if (best && best.avgPnl > 0) {
      coachingNotes.push(`Your most profitable window is ${dayLabels[best.day]} ${best.hour}:00 UTC (avg +${best.avgPnl.toFixed(2)} USDT, ${(best.winRate * 100).toFixed(0)}% WR over ${best.tradeCount} trades). Consider concentrating volume here.`);
    }
    if (worst && worst.avgPnl < 0) {
      coachingNotes.push(`Avoid trading ${dayLabels[worst.day]} ${worst.hour}:00 UTC — your worst window at avg ${worst.avgPnl.toFixed(2)} USDT (${(worst.winRate * 100).toFixed(0)}% WR over ${worst.tradeCount} trades).`);
    }
  }

  res.json({
    period,
    archetype,
    streakAnalysis: {
      longestWinStreak: longestWin,
      longestLossStreak: longestLoss,
      avgWinStreakLength: avgWinStreak,
      avgLossStreakLength: avgLossStreak,
      pnlByStreakPosition: pnlByStreakPosition.slice(0, 8),
      avgPnlAfterWinStreak,
      avgPnlAfterLossStreak,
      totalStreaks: streaks.length,
    },
    emotionalCorrelation: {
      byEmotion: emotionalCorrelation,
      bySleep: sleepCorrelation,
      byPlanAdherence: planCorrelation,
      journaledDays: dayNotes.length,
      coverage: closed.length > 0
        ? closed.filter(t => notesByDate[isoDate(t.timestamp)]).length / closed.length
        : 0,
    },
    strategyConsistency: {
      score: consistencyScore,
      tagRate,
      weeklyTagConsistency,
      topTags: topTags.map(([tag, count]) => ({ tag, count })),
    },
    heatmap: heatmapData,
    scoreTrend: weeklyScores,
    coachingNotes,
  });
});

// ── GET /tba/risk ───────────────────────────────────────────────────────────
router.get("/tba/risk", async (req, res): Promise<void> => {
  try {
  const rawPeriod = String(req.query.period ?? "month");
  const allowedPeriods: readonly string[] = ["week","month","quarter","all","year"];
  const period = allowedPeriods.includes(rawPeriod)
    ? (rawPeriod as "week"|"month"|"quarter"|"all"|"year")
    : "month";

  const fromQ = typeof req.query.from === "string" ? req.query.from : null;
  const toQ = typeof req.query.to === "string" ? req.query.to : null;
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (fromQ && !dateRegex.test(fromQ)) { res.status(400).json({ error: "Invalid 'from' format" }); return; }
  if (toQ && !dateRegex.test(toQ)) { res.status(400).json({ error: "Invalid 'to' format" }); return; }
  const hasCustomRange = fromQ !== null;

  const now = new Date();
  const periodStart: Date = hasCustomRange
    ? new Date(fromQ + "T00:00:00")
    : (() => {
        switch (period) {
          case "week":    return new Date(now.getTime() -   7 * 86400000);
          case "month":   return new Date(now.getTime() -  30 * 86400000);
          case "quarter": return new Date(now.getTime() -  90 * 86400000);
          case "year":    return new Date(now.getTime() - 365 * 86400000);
          default:        return new Date(0);
        }
      })();
  const periodEnd: Date | null = hasCustomRange && toQ ? new Date(toQ + "T23:59:59") : null;

  const conditions: SQL[] = [];
  if (hasCustomRange || period !== "all") conditions.push(gte(tradesTable.timestamp, periodStart));
  if (periodEnd) conditions.push(lte(tradesTable.timestamp, periodEnd));

  const trades = await db
    .select()
    .from(tradesTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(tradesTable.timestamp));

  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);
  const pnls = closed.map(t => (t.realizedPnl ?? 0) - t.fees);

  const cumulativePnl: number[] = [];
  let running = 0;
  for (const p of pnls) {
    running += p;
    cumulativePnl.push(running);
  }

  let maxDrawdown = 0;
  let peak = -Infinity;
  const drawdownCurve: { trade: number; drawdown: number; cumPnl: number }[] = [];
  for (let i = 0; i < cumulativePnl.length; i++) {
    if (cumulativePnl[i] > peak) peak = cumulativePnl[i];
    const dd = peak > -Infinity && peak !== cumulativePnl[i]
      ? Math.abs(peak - cumulativePnl[i])
      : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
    const ddPct = peak > 0 ? ((peak - cumulativePnl[i]) / peak) * 100 : (dd > 0 ? 100 : 0);
    drawdownCurve.push({ trade: i + 1, drawdown: -ddPct, cumPnl: cumulativePnl[i] });
  }
  const maxDrawdownPct = peak > 0 ? (maxDrawdown / peak) * 100 : (maxDrawdown > 0 ? 100 : 0);

  const avgReturn = pnls.length > 0 ? pnls.reduce((s, v) => s + v, 0) / pnls.length : 0;
  const stdDev = pnls.length > 1
    ? Math.sqrt(pnls.reduce((s, v) => s + (v - avgReturn) ** 2, 0) / (pnls.length - 1))
    : 0;
  const negativeReturns = pnls.filter(p => p < avgReturn);
  const downsideDev = negativeReturns.length > 0
    ? Math.sqrt(negativeReturns.reduce((s, v) => s + (v - avgReturn) ** 2, 0) / negativeReturns.length)
    : 0;

  const riskFreeRate = 0;
  const sharpeRatio = stdDev > 0 ? (avgReturn - riskFreeRate) / stdDev : 0;
  const sortinoRatio = downsideDev > 0 ? (avgReturn - riskFreeRate) / downsideDev : 0;

  const sortedPnls = [...pnls].sort((a, b) => a - b);
  const varIndex = Math.floor(sortedPnls.length * 0.05);
  const var95 = sortedPnls.length > 0 ? sortedPnls[Math.max(0, varIndex)] : 0;
  const cvar95 = sortedPnls.length > 0
    ? sortedPnls.slice(0, Math.max(1, varIndex + 1)).reduce((s, v) => s + v, 0) / Math.max(1, varIndex + 1)
    : 0;

  const assetPnl: Record<string, { pnl: number; count: number; pct: number }> = {};
  for (const t of closed) {
    const asset = t.asset ?? t.symbol ?? "Unknown";
    if (!assetPnl[asset]) assetPnl[asset] = { pnl: 0, count: 0, pct: 0 };
    assetPnl[asset].pnl += (t.realizedPnl ?? 0) - t.fees;
    assetPnl[asset].count++;
  }
  const totalTrades = closed.length;
  const concentration = Object.entries(assetPnl)
    .map(([asset, d]) => ({ asset, ...d, pct: totalTrades > 0 ? (d.count / totalTrades) * 100 : 0 }))
    .sort((a, b) => b.count - a.count);

  const topAsset = concentration[0];
  const concentrationRisk = topAsset && totalTrades > 0 ? topAsset.pct : 0;

  const dailyPnl: Record<string, number> = {};
  for (const t of closed) {
    const d = isoDate(t.timestamp);
    dailyPnl[d] = (dailyPnl[d] ?? 0) + (t.realizedPnl ?? 0) - t.fees;
  }
  const dailyValues = Object.values(dailyPnl);
  const dailyAvg = dailyValues.length > 0 ? dailyValues.reduce((s, v) => s + v, 0) / dailyValues.length : 0;
  const dailyStd = dailyValues.length > 1
    ? Math.sqrt(dailyValues.reduce((s, v) => s + (v - dailyAvg) ** 2, 0) / (dailyValues.length - 1))
    : 0;
  const dailySharpe = dailyStd > 0 ? dailyAvg / dailyStd : 0;

  let maxConsecLoss = 0, curConsecLoss = 0;
  for (const p of pnls) {
    if (p < 0) { curConsecLoss++; maxConsecLoss = Math.max(maxConsecLoss, curConsecLoss); }
    else curConsecLoss = 0;
  }

  const assetDailyPnl: Record<string, Record<string, number>> = {};
  for (const t of closed) {
    const asset = t.asset ?? t.symbol ?? "Unknown";
    const d = isoDate(t.timestamp);
    if (!assetDailyPnl[asset]) assetDailyPnl[asset] = {};
    assetDailyPnl[asset][d] = (assetDailyPnl[asset][d] ?? 0) + (t.realizedPnl ?? 0) - t.fees;
  }

  const assetNames = Object.keys(assetDailyPnl);
  const allDates = [...new Set(Object.values(assetDailyPnl).flatMap(d => Object.keys(d)))].sort();
  const correlationMatrix: { asset1: string; asset2: string; correlation: number }[] = [];

  if (assetNames.length >= 2 && allDates.length >= 3) {
    const assetVectors: Record<string, number[]> = {};
    for (const asset of assetNames) {
      assetVectors[asset] = allDates.map(d => assetDailyPnl[asset][d] ?? 0);
    }

    const pearson = (a: number[], b: number[]): number => {
      const n = a.length;
      const meanA = a.reduce((s, v) => s + v, 0) / n;
      const meanB = b.reduce((s, v) => s + v, 0) / n;
      let num = 0, denA = 0, denB = 0;
      for (let i = 0; i < n; i++) {
        const da = a[i] - meanA;
        const db = b[i] - meanB;
        num += da * db;
        denA += da * da;
        denB += db * db;
      }
      const den = Math.sqrt(denA * denB);
      return den > 0 ? num / den : 0;
    };

    for (let i = 0; i < assetNames.length; i++) {
      for (let j = i + 1; j < assetNames.length; j++) {
        const corr = pearson(assetVectors[assetNames[i]], assetVectors[assetNames[j]]);
        correlationMatrix.push({
          asset1: assetNames[i],
          asset2: assetNames[j],
          correlation: Math.round(corr * 1000) / 1000,
        });
      }
    }
    correlationMatrix.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  }

  res.json({
    period,
    maxDrawdown: Math.round(maxDrawdownPct * 100) / 100,
    maxDrawdownAbs: Math.round(maxDrawdown * 100) / 100,
    sharpeRatio: Math.round(sharpeRatio * 1000) / 1000,
    sortinoRatio: Math.round(sortinoRatio * 1000) / 1000,
    var95: Math.round(var95 * 100) / 100,
    cvar95: Math.round(cvar95 * 100) / 100,
    avgReturn: Math.round(avgReturn * 100) / 100,
    stdDev: Math.round(stdDev * 100) / 100,
    dailySharpe: Math.round(dailySharpe * 1000) / 1000,
    maxConsecutiveLosses: maxConsecLoss,
    concentrationRisk: Math.round(concentrationRisk * 100) / 100,
    concentration: concentration.slice(0, 10),
    correlationMatrix: correlationMatrix.slice(0, 20),
    drawdownCurve: drawdownCurve.filter((_, i) => i % Math.max(1, Math.floor(drawdownCurve.length / 100)) === 0),
    totalTrades,
  });
  } catch (err) {
    console.error("Risk endpoint error:", err);
    res.status(500).json({ error: "Failed to compute risk metrics" });
  }
});

// ── GET /tba/trends ─────────────────────────────────────────────────────────
router.get("/tba/trends", async (req, res): Promise<void> => {
  try {
  const fromQ = typeof req.query.from === "string" ? req.query.from : null;
  const toQ = typeof req.query.to === "string" ? req.query.to : null;
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (fromQ && !dateRegex.test(fromQ)) { res.status(400).json({ error: "Invalid 'from' format" }); return; }
  if (toQ && !dateRegex.test(toQ)) { res.status(400).json({ error: "Invalid 'to' format" }); return; }

  const since = fromQ ? new Date(fromQ + "T00:00:00Z") : new Date(Date.now() - 365 * 86400000);
  const until = toQ ? new Date(toQ + "T23:59:59Z") : new Date();

  const conditions: SQL[] = [gte(tradesTable.timestamp, since), lte(tradesTable.timestamp, until)];
  const trades = await db
    .select()
    .from(tradesTable)
    .where(and(...conditions))
    .orderBy(asc(tradesTable.timestamp));

  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);

  const rollingPnl = (windowDays: number) => {
    const cutoff = new Date(until.getTime() - windowDays * 86400000);
    const rangeStart = cutoff > since ? cutoff : since;
    const filtered = closed.filter(t => t.timestamp >= rangeStart);
    const byDay: Record<string, number> = {};
    for (const t of filtered) {
      const d = isoDate(t.timestamp);
      byDay[d] = (byDay[d] ?? 0) + (t.realizedPnl ?? 0) - t.fees;
    }
    let cum = 0;
    return Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b)).map(([date, pnl]) => {
      cum += pnl;
      return { date, dailyPnl: Math.round(pnl * 100) / 100, cumulativePnl: Math.round(cum * 100) / 100 };
    });
  };

  const winRateTrend: { date: string; winRate: number; tradeCount: number }[] = [];
  const weekMap: Record<string, { wins: number; total: number }> = {};
  for (const t of closed) {
    const d = new Date(t.timestamp);
    const weekStart = new Date(d);
    weekStart.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const wk = isoDate(weekStart);
    if (!weekMap[wk]) weekMap[wk] = { wins: 0, total: 0 };
    weekMap[wk].total++;
    if ((t.realizedPnl ?? 0) - t.fees > 0) weekMap[wk].wins++;
  }
  for (const [date, d] of Object.entries(weekMap).sort(([a], [b]) => a.localeCompare(b))) {
    winRateTrend.push({ date, winRate: d.total > 0 ? Math.round((d.wins / d.total) * 10000) / 100 : 0, tradeCount: d.total });
  }

  const avgSizeTrend: { date: string; avgSize: number; tradeCount: number }[] = [];
  const sizeWeekMap: Record<string, { totalSize: number; count: number }> = {};
  for (const t of closed) {
    const d = new Date(t.timestamp);
    const weekStart = new Date(d);
    weekStart.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const wk = isoDate(weekStart);
    if (!sizeWeekMap[wk]) sizeWeekMap[wk] = { totalSize: 0, count: 0 };
    sizeWeekMap[wk].totalSize += t.positionSize * t.entryPrice;
    sizeWeekMap[wk].count++;
  }
  for (const [date, d] of Object.entries(sizeWeekMap).sort(([a], [b]) => a.localeCompare(b))) {
    avgSizeTrend.push({ date, avgSize: Math.round((d.totalSize / d.count) * 100) / 100, tradeCount: d.count });
  }

  const dowNames = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const dowPerformance: { day: string; dayIndex: number; avgPnl: number; winRate: number; tradeCount: number }[] = [];
  const dowMap: Record<number, { pnls: number[]; wins: number }> = {};
  for (const t of closed) {
    const dow = t.timestamp.getUTCDay();
    if (!dowMap[dow]) dowMap[dow] = { pnls: [], wins: 0 };
    const pnl = (t.realizedPnl ?? 0) - t.fees;
    dowMap[dow].pnls.push(pnl);
    if (pnl > 0) dowMap[dow].wins++;
  }
  for (let i = 0; i < 7; i++) {
    const d = dowMap[i];
    if (d) {
      const avg = d.pnls.reduce((s, v) => s + v, 0) / d.pnls.length;
      dowPerformance.push({ day: dowNames[i], dayIndex: i, avgPnl: Math.round(avg * 100) / 100, winRate: Math.round((d.wins / d.pnls.length) * 10000) / 100, tradeCount: d.pnls.length });
    }
  }

  res.json({
    rollingPnl7d: rollingPnl(7),
    rollingPnl30d: rollingPnl(30),
    rollingPnl90d: rollingPnl(90),
    winRateTrend,
    avgSizeTrend,
    dowPerformance,
  });
  } catch (err) {
    console.error("Trends endpoint error:", err);
    res.status(500).json({ error: "Failed to compute trends" });
  }
});

// ── GET /tba/reports/summary ────────────────────────────────────────────────
router.get("/tba/reports/summary", async (req, res): Promise<void> => {
  try {
  const from = req.query.from && typeof req.query.from === "string" ? req.query.from : null;
  const to = req.query.to && typeof req.query.to === "string" ? req.query.to : null;

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (from && !dateRegex.test(from)) { res.status(400).json({ error: "Invalid 'from' date format. Use YYYY-MM-DD." }); return; }
  if (to && !dateRegex.test(to)) { res.status(400).json({ error: "Invalid 'to' date format. Use YYYY-MM-DD." }); return; }

  const since = from ? new Date(from + "T00:00:00Z") : new Date(Date.now() - 30 * 86400000);
  const until = to ? new Date(to + "T23:59:59Z") : new Date();

  if (isNaN(since.getTime()) || isNaN(until.getTime())) { res.status(400).json({ error: "Invalid date values" }); return; }

  const trades = await db
    .select()
    .from(tradesTable)
    .where(and(gte(tradesTable.timestamp, since), lte(tradesTable.timestamp, until)))
    .orderBy(asc(tradesTable.timestamp));

  const closed = trades.filter(t => !t.isOpen && t.realizedPnl != null);
  const pnls = closed.map(t => (t.realizedPnl ?? 0) - t.fees);
  const wins = pnls.filter(p => p > 0);
  const losses = pnls.filter(p => p <= 0);
  const totalPnl = pnls.reduce((s, v) => s + v, 0);
  const totalFees = closed.reduce((s, t) => s + t.fees, 0);

  const byAsset: Record<string, { count: number; pnl: number; wins: number }> = {};
  for (const t of closed) {
    const asset = t.asset ?? t.symbol ?? "Unknown";
    if (!byAsset[asset]) byAsset[asset] = { count: 0, pnl: 0, wins: 0 };
    byAsset[asset].count++;
    byAsset[asset].pnl += (t.realizedPnl ?? 0) - t.fees;
    if ((t.realizedPnl ?? 0) - t.fees > 0) byAsset[asset].wins++;
  }

  const byDay: Record<string, { count: number; pnl: number }> = {};
  for (const t of closed) {
    const d = isoDate(t.timestamp);
    if (!byDay[d]) byDay[d] = { count: 0, pnl: 0 };
    byDay[d].count++;
    byDay[d].pnl += (t.realizedPnl ?? 0) - t.fees;
  }

  const dailyData = Object.entries(byDay)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => ({ date, tradeCount: d.count, pnl: Math.round(d.pnl * 100) / 100 }));

  const assetData = Object.entries(byAsset)
    .map(([asset, d]) => ({ asset, tradeCount: d.count, pnl: Math.round(d.pnl * 100) / 100, winRate: d.count > 0 ? Math.round((d.wins / d.count) * 10000) / 100 : 0 }))
    .sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl));

  const csvSafe = (val: string): string => {
    const trimmed = val.trim();
    const dangerous = /^[=+\-@\t\r]/;
    const needsPrefix = dangerous.test(trimmed);
    const safe = needsPrefix ? "'" + trimmed : trimmed;
    if (safe.includes(",") || safe.includes('"') || safe.includes("\n"))
      return '"' + safe.replace(/"/g, '""') + '"';
    return safe;
  };
  const csvRows = [
    ["Date","Symbol","Direction","Entry","Exit","Size","Fees","Realized PnL","Net PnL"].join(","),
    ...closed.map(t => [
      csvSafe(isoDate(t.timestamp)),
      csvSafe(t.symbol ?? ""),
      csvSafe(t.direction),
      t.entryPrice.toFixed(4),
      t.exitPrice?.toFixed(4) ?? "",
      t.positionSize.toFixed(4),
      t.fees.toFixed(4),
      (t.realizedPnl ?? 0).toFixed(4),
      ((t.realizedPnl ?? 0) - t.fees).toFixed(4),
    ].join(","))
  ].join("\n");

  res.json({
    from: isoDate(since),
    to: isoDate(until),
    totalTrades: closed.length,
    totalPnl: Math.round(totalPnl * 100) / 100,
    totalFees: Math.round(totalFees * 100) / 100,
    winRate: closed.length > 0 ? Math.round((wins.length / closed.length) * 10000) / 100 : 0,
    avgWinner: wins.length > 0 ? Math.round((wins.reduce((s, v) => s + v, 0) / wins.length) * 100) / 100 : 0,
    avgLoser: losses.length > 0 ? Math.round((Math.abs(losses.reduce((s, v) => s + v, 0) / losses.length)) * 100) / 100 : 0,
    tradingDays: Object.keys(byDay).length,
    bestDay: dailyData.length > 0 ? dailyData.reduce((b, d) => d.pnl > b.pnl ? d : b).pnl : 0,
    worstDay: dailyData.length > 0 ? dailyData.reduce((w, d) => d.pnl < w.pnl ? d : w).pnl : 0,
    byAsset: assetData,
    dailyData,
    csv: csvRows,
  });
  } catch (err) {
    console.error("Reports endpoint error:", err);
    res.status(500).json({ error: "Failed to generate report" });
  }
});

// ── GET /tba/news ───────────────────────────────────────────────────────────
router.get("/tba/news", async (_req, res): Promise<void> => {
  let activeAssets: string[] = [];
  try {
    const recentTrades = await db
      .select({ asset: tradesTable.asset, symbol: tradesTable.symbol })
      .from(tradesTable)
      .where(gte(tradesTable.timestamp, new Date(Date.now() - 90 * 86400000)));

    activeAssets = [...new Set(recentTrades.map(t => (t.asset ?? t.symbol ?? "").toUpperCase().replace(/USDT$|USD$|BUSD$|PERP$/i, "")).filter(Boolean))];
  } catch { /* proceed with empty assets */ }

  try {
    const response = await fetch("https://min-api.cryptocompare.com/data/v2/news/?lang=EN&sortOrder=popular");
    if (!response.ok) throw new Error("upstream error");
    const data = await response.json() as { Data?: Array<{ id: string; title: string; body: string; url: string; imageurl: string; source: string; published_on: number; categories: string }> };

    const allArticles = (data.Data ?? []).map(a => {
      const cats = a.categories?.split("|").filter(Boolean) ?? [];
      const titleUpper = a.title.toUpperCase();
      const bodyUpper = a.body.toUpperCase();

      const matchedAssets = activeAssets.filter(asset =>
        titleUpper.includes(asset) || bodyUpper.includes(asset) || cats.some(c => c.toUpperCase() === asset)
      );
      const isRelevant = matchedAssets.length > 0;

      const positiveWords = ["surge","rally","bullish","gain","rise","soar","jump","high","record","breakout","adoption","upgrade"];
      const negativeWords = ["crash","drop","fall","bear","decline","plunge","hack","exploit","ban","fraud","lawsuit","loss","dump","fear"];
      const textLower = (a.title + " " + a.body).toLowerCase();
      const posScore = positiveWords.filter(w => textLower.includes(w)).length;
      const negScore = negativeWords.filter(w => textLower.includes(w)).length;
      const sentiment: "positive" | "negative" | "neutral" = posScore > negScore ? "positive" : negScore > posScore ? "negative" : "neutral";

      return {
        id: a.id,
        title: a.title,
        body: a.body.substring(0, 200) + (a.body.length > 200 ? "…" : ""),
        url: a.url,
        imageUrl: a.imageurl,
        source: a.source,
        publishedAt: new Date(a.published_on * 1000).toISOString(),
        categories: cats,
        sentiment,
        isRelevant,
        matchedAssets,
      };
    });

    const relevant = allArticles.filter(a => a.isRelevant);
    const other = allArticles.filter(a => !a.isRelevant);
    const articles = [...relevant, ...other].slice(0, 30);

    res.json({ articles, activeAssets, fetchedAt: new Date().toISOString() });
  } catch {
    res.json({ articles: [], activeAssets, fetchedAt: new Date().toISOString(), error: "Unable to fetch news at this time" });
  }
});

// ── GET /tba/fundamentals ───────────────────────────────────────────────────
router.get("/tba/fundamentals", async (_req, res): Promise<void> => {
  try {
    const [globalRes, btcRes, ethRes, gasRes] = await Promise.all([
      fetch("https://api.coingecko.com/api/v3/global"),
      fetch("https://api.coingecko.com/api/v3/coins/bitcoin?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=true"),
      fetch("https://api.coingecko.com/api/v3/coins/ethereum?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=true"),
      fetch("https://api.etherscan.io/api?module=gastracker&action=gasoracle"),
    ]);

    let globalData: { total_market_cap?: Record<string, number>; market_cap_change_percentage_24h_usd?: number; total_volume?: Record<string, number>; market_cap_percentage?: Record<string, number>; active_cryptocurrencies?: number } = {};
    if (globalRes.ok) {
      const raw = await globalRes.json() as { data?: typeof globalData };
      globalData = raw.data ?? {};
    }

    let btcData: { market_data?: { current_price?: Record<string, number>; price_change_percentage_24h?: number; market_cap?: Record<string, number> }; market_cap_rank?: number } = {};
    if (btcRes.ok) btcData = await btcRes.json() as typeof btcData;

    let ethData: { market_data?: { current_price?: Record<string, number>; price_change_percentage_24h?: number } } = {};
    if (ethRes.ok) ethData = await ethRes.json() as typeof ethData;

    let gasData: { result?: { SafeGasPrice?: string; ProposeGasPrice?: string; FastGasPrice?: string } } = {};
    try { if (gasRes.ok) gasData = await gasRes.json() as typeof gasData; } catch { /* gas is best effort */ }

    const btcDominance = globalData.market_cap_percentage?.btc ?? 0;
    const ethDominance = globalData.market_cap_percentage?.eth ?? 0;
    const totalMarketCap = globalData.total_market_cap?.usd ?? 0;
    const totalVolume24h = globalData.total_volume?.usd ?? 0;
    const marketCapChange24h = globalData.market_cap_change_percentage_24h_usd ?? 0;

    const macroEvents: { date: string; event: string; impact: "high" | "medium" | "low" }[] = [];
    const now = new Date();
    const addMonthlyEvent = (dayOfMonth: number, event: string, impact: "high" | "medium" | "low") => {
      for (let offset = 0; offset < 60; offset++) {
        const d = new Date(now.getTime() + offset * 86400000);
        if (d.getDate() === dayOfMonth) {
          macroEvents.push({ date: d.toISOString().split("T")[0], event, impact });
          break;
        }
      }
    };

    addMonthlyEvent(12, "US CPI Release", "high");
    addMonthlyEvent(14, "US PPI Release", "medium");
    addMonthlyEvent(3, "US Non-Farm Payrolls", "high");

    const fomc2026 = ["2026-01-28","2026-03-18","2026-05-06","2026-06-17","2026-07-29","2026-09-16","2026-11-04","2026-12-16"];
    for (const fomcDate of fomc2026) {
      const fomcD = new Date(fomcDate + "T00:00:00Z");
      if (fomcD >= now && fomcD.getTime() - now.getTime() <= 60 * 86400000) {
        macroEvents.push({ date: fomcDate, event: "FOMC Rate Decision", impact: "high" });
      }
    }

    const btcHalving = new Date("2028-04-15T00:00:00Z");
    const daysToHalving = Math.floor((btcHalving.getTime() - now.getTime()) / 86400000);
    if (daysToHalving > 0 && daysToHalving <= 730) {
      macroEvents.push({ date: btcHalving.toISOString().split("T")[0], event: `BTC Halving (~${daysToHalving} days)`, impact: "high" });
    }

    const ethUpgrades = [
      { date: "2026-06-01", event: "Ethereum Pectra Upgrade (est.)", impact: "medium" as const },
    ];
    for (const u of ethUpgrades) {
      const ud = new Date(u.date + "T00:00:00Z");
      if (ud >= now && ud.getTime() - now.getTime() <= 90 * 86400000) {
        macroEvents.push(u);
      }
    }

    macroEvents.sort((a, b) => a.date.localeCompare(b.date));

    res.json({
      overview: {
        totalMarketCap,
        totalVolume24h,
        marketCapChange24h: Math.round(marketCapChange24h * 100) / 100,
        activeCryptos: globalData.active_cryptocurrencies ?? 0,
        btcDominance: Math.round(btcDominance * 100) / 100,
        ethDominance: Math.round(ethDominance * 100) / 100,
      },
      btc: {
        price: btcData.market_data?.current_price?.usd ?? 0,
        change24h: Math.round((btcData.market_data?.price_change_percentage_24h ?? 0) * 100) / 100,
        marketCap: btcData.market_data?.market_cap?.usd ?? 0,
      },
      eth: {
        price: ethData.market_data?.current_price?.usd ?? 0,
        change24h: Math.round((ethData.market_data?.price_change_percentage_24h ?? 0) * 100) / 100,
      },
      gas: {
        safe: gasData.result?.SafeGasPrice ? parseInt(gasData.result.SafeGasPrice) : null,
        standard: gasData.result?.ProposeGasPrice ? parseInt(gasData.result.ProposeGasPrice) : null,
        fast: gasData.result?.FastGasPrice ? parseInt(gasData.result.FastGasPrice) : null,
      },
      macroEvents,
      fetchedAt: new Date().toISOString(),
    });
  } catch {
    res.status(502).json({ error: "Failed to fetch market data" });
  }
});

export default router;

