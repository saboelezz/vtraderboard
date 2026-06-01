import { Router, type IRouter } from "express";
import { db, tradesTable, tradeTagsTable } from "@workspace/db";
import { eq, and, gte, lte, desc, inArray, sql, count } from "drizzle-orm";
import {
  CreateTradeBody,
  DeleteTradeParams,
  ImportTradesBody,
  ImportTradesResponse,
} from "@workspace/api-zod";
import { z } from "zod";

const router: IRouter = Router();

const AdvancedTradesQuery = z.object({
  exchange: z.string().optional(),
  instrumentType: z.enum(["spot", "futures", "options"]).optional(),
  asset: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  direction: z.string().optional(),
  leverageMin: z.coerce.number().optional(),
  leverageMax: z.coerce.number().optional(),
  pnlMin: z.coerce.number().optional(),
  pnlMax: z.coerce.number().optional(),
  tags: z.string().optional(),
  page: z.coerce.number().default(1),
  limit: z.coerce.number().default(50),
});

function buildFilterConditions(params: z.infer<typeof AdvancedTradesQuery>) {
  const conditions = [];
  if (params.exchange) conditions.push(eq(tradesTable.exchange, params.exchange));
  if (params.instrumentType) conditions.push(eq(tradesTable.instrumentType, params.instrumentType));
  if (params.asset) conditions.push(sql`UPPER(${tradesTable.asset}) LIKE ${'%' + params.asset.toUpperCase() + '%'}`);
  if (params.dateFrom) {
    const d = new Date(params.dateFrom);
    if (!isNaN(d.getTime())) conditions.push(gte(tradesTable.timestamp, d));
  }
  if (params.dateTo) {
    const d = new Date(params.dateTo + "T23:59:59Z");
    if (!isNaN(d.getTime())) conditions.push(lte(tradesTable.timestamp, d));
  }
  if (params.direction) {
    if (params.direction === "long") {
      conditions.push(sql`${tradesTable.direction} IN ('buy', 'long', 'open_long')`);
    } else if (params.direction === "short") {
      conditions.push(sql`${tradesTable.direction} IN ('sell', 'short', 'open_short')`);
    }
  }
  if (params.leverageMin != null) conditions.push(gte(tradesTable.leverage, params.leverageMin));
  if (params.leverageMax != null) conditions.push(lte(tradesTable.leverage, params.leverageMax));
  if (params.pnlMin != null) conditions.push(gte(tradesTable.realizedPnl, params.pnlMin));
  if (params.pnlMax != null) conditions.push(lte(tradesTable.realizedPnl, params.pnlMax));
  return conditions;
}

async function applyTagFilter(conditions: ReturnType<typeof buildFilterConditions>, tagsParam: string | undefined) {
  if (!tagsParam) return;
  const tags = tagsParam.split(",").map(t => t.trim()).filter(Boolean);
  if (tags.length === 0) return;
  const tagRows = await db
    .select({ tradeId: tradeTagsTable.tradeId })
    .from(tradeTagsTable)
    .where(inArray(tradeTagsTable.tag, tags));
  const tradeIds = [...new Set(tagRows.map(r => r.tradeId))];
  if (tradeIds.length === 0) {
    conditions.push(sql`1 = 0`);
  } else {
    conditions.push(inArray(tradesTable.id, tradeIds));
  }
}

function computeDuration(t: { timestamp: Date; createdAt: Date; isOpen: boolean; exitPrice: number | null }): number | null {
  if (t.isOpen) return null;
  if (t.exitPrice == null) return null;
  const entryTime = t.timestamp.getTime();
  const createdTime = t.createdAt.getTime();
  if (createdTime <= entryTime) return null;
  const diffMs = createdTime - entryTime;
  if (diffMs < 60000) return null;
  return Math.round(diffMs / 60000);
}

router.get("/trades", async (req, res): Promise<void> => {
  const parsed = AdvancedTradesQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const params = parsed.data;
  const { page, limit } = params;
  const conditions = buildFilterConditions(params);
  await applyTagFilter(conditions, params.tags);

  const finalWhere = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (page - 1) * limit;

  const [trades, countResult] = await Promise.all([
    db
      .select()
      .from(tradesTable)
      .where(finalWhere)
      .orderBy(desc(tradesTable.timestamp))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(tradesTable)
      .where(finalWhere),
  ]);

  const totalCount = countResult[0]?.total ?? 0;

  const allTradeIds = trades.map(t => t.id);
  const tagsMap: Record<number, string[]> = {};
  if (allTradeIds.length > 0) {
    const tagRows = await db
      .select()
      .from(tradeTagsTable)
      .where(inArray(tradeTagsTable.tradeId, allTradeIds));
    for (const r of tagRows) {
      if (!tagsMap[r.tradeId]) tagsMap[r.tradeId] = [];
      tagsMap[r.tradeId].push(r.tag);
    }
  }

  const enrichedTrades = trades.map((t) => ({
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
    fundingRate: t.fundingRate ?? null,
    realizedPnl: t.realizedPnl ?? null,
    remarks: t.remarks ?? null,
    leverage: t.leverage ?? 1,
    marginUsed: t.marginUsed ?? null,
    isOpen: t.isOpen,
    expiry: t.expiry ?? null,
    strikePrice: t.strikePrice ?? null,
    optionType: t.optionType ?? null,
    durationMinutes: computeDuration(t),
    tags: tagsMap[t.id] ?? [],
  }));

  res.json({
    trades: enrichedTrades,
    total: totalCount,
    page,
    limit,
  });
});

router.get("/trades/analytics", async (req, res): Promise<void> => {
  const parsed = AdvancedTradesQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const params = parsed.data;
  const conditions = buildFilterConditions(params);
  await applyTagFilter(conditions, params.tags);
  const finalWhere = conditions.length > 0 ? and(...conditions) : undefined;

  const trades = await db
    .select()
    .from(tradesTable)
    .where(finalWhere)
    .orderBy(desc(tradesTable.timestamp))
    .limit(500);

  const items = trades.map(t => ({
    asset: t.asset,
    direction: t.direction,
    timestamp: t.timestamp.toISOString(),
    leverage: t.leverage ?? 1,
    realizedPnl: t.realizedPnl ?? null,
    isOpen: t.isOpen,
    durationMinutes: computeDuration(t),
  }));

  res.json({ items, total: items.length });
});

router.get("/trades/narrative", async (req, res): Promise<void> => {
  const parsed = AdvancedTradesQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const params = parsed.data;
  const conditions = buildFilterConditions(params);
  await applyTagFilter(conditions, params.tags);
  const finalWhere = conditions.length > 0 ? and(...conditions) : undefined;

  const trades = await db
    .select()
    .from(tradesTable)
    .where(finalWhere)
    .orderBy(desc(tradesTable.timestamp))
    .limit(200);

  if (trades.length === 0) {
    res.json({ narrative: "No trades match the current filters.", stats: null });
    return;
  }

  const totalTrades = trades.length;
  const closedTrades = trades.filter(t => !t.isOpen && t.realizedPnl != null);
  const openTrades = trades.filter(t => t.isOpen);
  const winners = closedTrades.filter(t => (t.realizedPnl ?? 0) > 0);
  const losers = closedTrades.filter(t => (t.realizedPnl ?? 0) <= 0);
  const totalPnl = closedTrades.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
  const totalFees = trades.reduce((s, t) => s + t.fees, 0);
  const netPnl = totalPnl - totalFees;
  const winRate = closedTrades.length > 0 ? (winners.length / closedTrades.length * 100) : 0;

  const assetCounts: Record<string, number> = {};
  for (const t of trades) {
    assetCounts[t.asset] = (assetCounts[t.asset] ?? 0) + 1;
  }
  const topAssets = Object.entries(assetCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);

  const longCount = trades.filter(t => ["buy", "long", "open_long"].includes(t.direction)).length;
  const shortCount = trades.filter(t => ["sell", "short", "open_short"].includes(t.direction)).length;
  const avgLeverage = trades.reduce((s, t) => s + (t.leverage ?? 1), 0) / trades.length;

  const parts: string[] = [];

  parts.push(`Across ${totalTrades} trade${totalTrades !== 1 ? "s" : ""}, you have ${closedTrades.length} closed and ${openTrades.length} open position${openTrades.length !== 1 ? "s" : ""}.`);

  if (closedTrades.length > 0) {
    parts.push(`Your net P&L is ${netPnl >= 0 ? "+" : ""}$${netPnl.toFixed(2)} (${totalFees > 0 ? `$${totalFees.toFixed(2)} in fees` : "no fees"}).`);
    parts.push(`Win rate: ${winRate.toFixed(0)}% (${winners.length}W / ${losers.length}L).`);
  }

  if (topAssets.length > 0) {
    const assetStr = topAssets.map(([a, c]) => `${a} (${c})`).join(", ");
    parts.push(`Most traded: ${assetStr}.`);
  }

  if (longCount > 0 || shortCount > 0) {
    parts.push(`Direction split: ${longCount} long, ${shortCount} short.`);
  }

  if (avgLeverage > 1.5) {
    parts.push(`Average leverage: ${avgLeverage.toFixed(1)}x.`);
  }

  if (winners.length > 0) {
    const bestTrade = winners.reduce((best, t) => (t.realizedPnl ?? 0) > (best.realizedPnl ?? 0) ? t : best);
    parts.push(`Best trade: ${bestTrade.symbol} at +$${(bestTrade.realizedPnl ?? 0).toFixed(2)}.`);
  }

  res.json({
    narrative: parts.join(" "),
    stats: {
      totalTrades,
      closedTrades: closedTrades.length,
      openTrades: openTrades.length,
      winners: winners.length,
      losers: losers.length,
      totalPnl: +totalPnl.toFixed(2),
      totalFees: +totalFees.toFixed(2),
      netPnl: +netPnl.toFixed(2),
      winRate: +winRate.toFixed(1),
      avgLeverage: +avgLeverage.toFixed(1),
    },
  });
});

router.post("/trades", async (req, res): Promise<void> => {
  const parsed = CreateTradeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const [trade] = await db
    .insert(tradesTable)
    .values({
      timestamp: new Date(data.timestamp),
      exchange: data.exchange,
      instrumentType: data.instrumentType,
      asset: data.asset.toUpperCase(),
      symbol: data.symbol.toUpperCase(),
      direction: data.direction,
      positionSize: data.positionSize,
      entryPrice: data.entryPrice,
      exitPrice: data.exitPrice ?? null,
      fees: data.fees,
      fundingRate: data.fundingRate ?? null,
      realizedPnl: data.realizedPnl ?? null,
      remarks: data.remarks ?? null,
      leverage: data.leverage ?? 1,
      marginUsed: data.marginUsed ?? null,
      isOpen: data.exitPrice == null,
      expiry: data.expiry ?? null,
      strikePrice: data.strikePrice ?? null,
      optionType: data.optionType ?? null,
    })
    .returning();

  res.status(201).json({
    ...trade,
    timestamp: trade.timestamp.toISOString(),
  });
});

router.delete("/trades/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const parsed = DeleteTradeParams.safeParse({ id: raw });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [deleted] = await db
    .delete(tradesTable)
    .where(eq(tradesTable.id, parsed.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Trade not found" });
    return;
  }

  res.sendStatus(204);
});

router.post("/trades/import", async (req, res): Promise<void> => {
  const parsed = ImportTradesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { csvData, exchange, instrumentType } = parsed.data;
  const lines = csvData.trim().split("\n");
  if (lines.length < 2) {
    res.json(ImportTradesResponse.parse({ imported: 0, failed: 0, errors: ["CSV has no data rows"] }));
    return;
  }

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  let imported = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    try {
      const values = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => { row[h] = values[idx] ?? ""; });

      const timestamp = row["timestamp"] || row["date"] || row["time"] || new Date().toISOString();
      const asset = (row["asset"] || row["coin"] || row["symbol"] || "").toUpperCase().replace(/USDT?$/, "").replace(/USD$/, "");
      const symbol = (row["symbol"] || row["pair"] || `${asset}USDT`).toUpperCase();
      const direction = (row["direction"] || row["side"] || row["type"] || "buy").toLowerCase();
      const positionSize = parseFloat(row["quantity"] || row["amount"] || row["position_size"] || "0");
      const entryPrice = parseFloat(row["entry_price"] || row["price"] || row["open_price"] || "0");
      const exitPrice = row["exit_price"] || row["close_price"] ? parseFloat(row["exit_price"] || row["close_price"]) : null;
      const fees = parseFloat(row["fees"] || row["fee"] || row["commission"] || "0");
      const realizedPnl = row["realized_pnl"] || row["pnl"] ? parseFloat(row["realized_pnl"] || row["pnl"]) : null;
      const remarks = row["remarks"] || row["notes"] || null;
      const leverage = row["leverage"] ? parseFloat(row["leverage"]) : 1;
      const marginUsed = row["margin_used"] || row["margin"] ? parseFloat(row["margin_used"] || row["margin"]) : null;

      if (!asset || isNaN(positionSize) || isNaN(entryPrice)) {
        errors.push(`Row ${i}: Missing required fields (asset, quantity, entry_price)`);
        failed++;
        continue;
      }

      await db.insert(tradesTable).values({
        timestamp: new Date(timestamp),
        exchange,
        instrumentType,
        asset,
        symbol,
        direction,
        positionSize,
        entryPrice,
        exitPrice,
        fees,
        realizedPnl,
        remarks,
        leverage: isNaN(leverage) ? 1 : leverage,
        marginUsed: marginUsed != null && !isNaN(marginUsed) ? marginUsed : null,
        isOpen: exitPrice == null,
      });

      imported++;
    } catch (err) {
      errors.push(`Row ${i}: ${err instanceof Error ? err.message : "Parse error"}`);
      failed++;
    }
  }

  res.json(ImportTradesResponse.parse({ imported, failed, errors }));
});

export default router;
