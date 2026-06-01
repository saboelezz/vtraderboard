import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { and, gte, lte, eq, sql } from "drizzle-orm";
import {
  GetPortfolioSummaryResponse,
  GetPortfolioPnlResponse,
  GetPortfolioPnlQueryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/portfolio/summary", async (_req, res): Promise<void> => {
  const allTrades = await db.select().from(tradesTable);

  const closedTrades = allTrades.filter((t) => !t.isOpen && t.realizedPnl != null);
  const openTrades = allTrades.filter((t) => t.isOpen);

  const totalFeesPaid = allTrades.reduce((s, t) => s + (t.fees ?? 0), 0);

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 7);
  const monthStart = new Date(todayStart);
  monthStart.setDate(monthStart.getDate() - 30);

  const realizedPnlToday = closedTrades
    .filter((t) => new Date(t.timestamp) >= todayStart)
    .reduce((s, t) => s + (t.realizedPnl ?? 0), 0);

  const realizedPnlWeek = closedTrades
    .filter((t) => new Date(t.timestamp) >= weekStart)
    .reduce((s, t) => s + (t.realizedPnl ?? 0), 0);

  const realizedPnlMonth = closedTrades
    .filter((t) => new Date(t.timestamp) >= monthStart)
    .reduce((s, t) => s + (t.realizedPnl ?? 0), 0);

  const wins = closedTrades.filter((t) => (t.realizedPnl ?? 0) > 0);
  const losses = closedTrades.filter((t) => (t.realizedPnl ?? 0) < 0);
  const winRate = closedTrades.length > 0 ? (wins.length / closedTrades.length) * 100 : 0;
  const avgWin = wins.length > 0 ? wins.reduce((s, t) => s + (t.realizedPnl ?? 0), 0) / wins.length : 0;
  const avgLoss = losses.length > 0 ? Math.abs(losses.reduce((s, t) => s + (t.realizedPnl ?? 0), 0) / losses.length) : 0;

  // Estimate total balance from spot holdings (open buy trades)
  const spotValue = openTrades
    .filter((t) => t.instrumentType === "spot" && (t.direction === "buy"))
    .reduce((s, t) => s + t.positionSize * t.entryPrice, 0);

  const unrealizedPnl = 0; // Would need live prices to calculate

  const summary = GetPortfolioSummaryResponse.parse({
    totalBalance: spotValue,
    unrealizedPnl,
    realizedPnlToday,
    realizedPnlWeek,
    realizedPnlMonth,
    totalFeesPaid,
    openPositionsCount: openTrades.length,
    totalTradesCount: allTrades.length,
    winRate,
    avgWin,
    avgLoss,
  });

  res.json(summary);
});

router.get("/portfolio/pnl", async (req, res): Promise<void> => {
  const rawQuery = {
    ...req.query,
    ...(req.query.days !== undefined ? { days: Number(req.query.days) } : {}),
  };
  const parsed = GetPortfolioPnlQueryParams.safeParse(rawQuery);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { days = 7, exchange, instrumentType, asset } = parsed.data;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);

  let query = db
    .select()
    .from(tradesTable)
    .where(gte(tradesTable.timestamp, cutoff))
    .$dynamic();

  const conditions = [gte(tradesTable.timestamp, cutoff)];
  if (exchange) conditions.push(eq(tradesTable.exchange, exchange));
  if (instrumentType) conditions.push(eq(tradesTable.instrumentType, instrumentType));
  if (asset) conditions.push(eq(tradesTable.asset, asset));

  const trades = await db
    .select()
    .from(tradesTable)
    .where(and(...conditions));

  // Group by date
  const byDate: Record<
    string,
    { realizedPnl: number; fees: number; fundingCosts: number; tradeCount: number }
  > = {};

  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split("T")[0];
    byDate[key] = { realizedPnl: 0, fees: 0, fundingCosts: 0, tradeCount: 0 };
  }

  for (const t of trades) {
    const key = new Date(t.timestamp).toISOString().split("T")[0];
    if (!byDate[key]) continue;
    byDate[key].realizedPnl += t.realizedPnl ?? 0;
    byDate[key].fees += t.fees ?? 0;
    byDate[key].fundingCosts += t.fundingRate ? Math.abs(t.fundingRate) * t.positionSize * t.entryPrice : 0;
    byDate[key].tradeCount += 1;
  }

  const daysList = Object.entries(byDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => ({
      date,
      realizedPnl: data.realizedPnl,
      fees: data.fees,
      fundingCosts: data.fundingCosts,
      netPnl: data.realizedPnl - data.fees - data.fundingCosts,
      tradeCount: data.tradeCount,
    }));

  const result = GetPortfolioPnlResponse.parse({
    days: daysList,
    totalRealizedPnl: daysList.reduce((s, d) => s + d.realizedPnl, 0),
    totalFees: daysList.reduce((s, d) => s + d.fees, 0),
    totalFundingCosts: daysList.reduce((s, d) => s + d.fundingCosts, 0),
  });

  res.json(result);
});

export default router;
