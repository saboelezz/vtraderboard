import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/risk", async (_req, res): Promise<void> => {
  const allTrades = await db.select().from(tradesTable);
  const closedTrades = allTrades
    .filter((t) => !t.isOpen && t.realizedPnl != null)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  const openTrades = allTrades.filter((t) => t.isOpen);

  // --- Equity curve & drawdown ---
  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;
  let currentDrawdown = 0;
  const equityCurve: { date: string; equity: number; drawdown: number }[] = [];

  for (const t of closedTrades) {
    equity += (t.realizedPnl ?? 0) - (t.fees ?? 0);
    if (equity > peak) peak = equity;
    const dd = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
    equityCurve.push({
      date: new Date(t.timestamp).toISOString().split("T")[0],
      equity: Math.round(equity * 100) / 100,
      drawdown: Math.round(dd * 100) / 100,
    });
  }
  currentDrawdown = peak > 0 ? ((peak - equity) / peak) * 100 : 0;

  // --- Daily PnL for Sharpe / Volatility ---
  const dailyPnl: Record<string, number> = {};
  for (const t of closedTrades) {
    const day = new Date(t.timestamp).toISOString().split("T")[0];
    dailyPnl[day] = (dailyPnl[day] ?? 0) + (t.realizedPnl ?? 0) - (t.fees ?? 0);
  }
  const pnlValues = Object.values(dailyPnl);
  const mean = pnlValues.length > 0 ? pnlValues.reduce((a, b) => a + b, 0) / pnlValues.length : 0;
  const variance =
    pnlValues.length > 1
      ? pnlValues.reduce((a, b) => a + (b - mean) ** 2, 0) / (pnlValues.length - 1)
      : 0;
  const stdDev = Math.sqrt(variance);
  // Annualized Sharpe (simplified, 0% risk-free rate)
  const sharpe = stdDev > 0 ? (mean / stdDev) * Math.sqrt(365) : 0;
  // Historical VaR 95%
  const sorted = [...pnlValues].sort((a, b) => a - b);
  const varIdx = Math.floor(sorted.length * 0.05);
  const var95 = sorted.length > 0 ? sorted[varIdx] ?? 0 : 0;

  // --- Leverage exposure ---
  const leverageExposure = openTrades.reduce((s, t) => {
    if (t.instrumentType === "futures") {
      return s + t.positionSize * t.entryPrice;
    }
    return s;
  }, 0);

  // --- Funding cost tracking ---
  const now = new Date();
  const day7 = new Date(now); day7.setDate(day7.getDate() - 7);
  const day30 = new Date(now); day30.setDate(day30.getDate() - 30);
  const fundingCost7d = allTrades
    .filter((t) => t.fundingRate != null && new Date(t.timestamp) >= day7)
    .reduce((s, t) => s + Math.abs(t.fundingRate ?? 0) * t.positionSize * t.entryPrice, 0);
  const fundingCost30d = allTrades
    .filter((t) => t.fundingRate != null && new Date(t.timestamp) >= day30)
    .reduce((s, t) => s + Math.abs(t.fundingRate ?? 0) * t.positionSize * t.entryPrice, 0);

  // --- Concentration risk ---
  const assetExposure: Record<string, number> = {};
  for (const t of openTrades) {
    const val = t.positionSize * t.entryPrice;
    assetExposure[t.asset] = (assetExposure[t.asset] ?? 0) + val;
  }
  const totalExposure = Object.values(assetExposure).reduce((a, b) => a + b, 0);
  const concentration = Object.entries(assetExposure)
    .map(([asset, val]) => ({
      asset,
      value: Math.round(val * 100) / 100,
      pct: totalExposure > 0 ? Math.round((val / totalExposure) * 10000) / 100 : 0,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  // --- Largest single loss ---
  const losses = closedTrades.map((t) => (t.realizedPnl ?? 0) - (t.fees ?? 0)).filter((v) => v < 0);
  const largestLoss = losses.length > 0 ? Math.min(...losses) : 0;
  const largestWin = closedTrades.length > 0 ? Math.max(...closedTrades.map((t) => (t.realizedPnl ?? 0))) : 0;

  // --- Exchange breakdown ---
  const exchangeBreakdown: Record<string, { pnl: number; fees: number; trades: number }> = {};
  for (const t of closedTrades) {
    if (!exchangeBreakdown[t.exchange]) {
      exchangeBreakdown[t.exchange] = { pnl: 0, fees: 0, trades: 0 };
    }
    exchangeBreakdown[t.exchange].pnl += t.realizedPnl ?? 0;
    exchangeBreakdown[t.exchange].fees += t.fees ?? 0;
    exchangeBreakdown[t.exchange].trades += 1;
  }

  // --- Instrument breakdown ---
  const instrumentBreakdown: Record<string, { pnl: number; trades: number }> = {};
  for (const t of closedTrades) {
    if (!instrumentBreakdown[t.instrumentType]) {
      instrumentBreakdown[t.instrumentType] = { pnl: 0, trades: 0 };
    }
    instrumentBreakdown[t.instrumentType].pnl += t.realizedPnl ?? 0;
    instrumentBreakdown[t.instrumentType].trades += 1;
  }

  res.json({
    summary: {
      totalEquity: Math.round(equity * 100) / 100,
      maxDrawdownPct: Math.round(maxDrawdown * 100) / 100,
      currentDrawdownPct: Math.round(currentDrawdown * 100) / 100,
      sharpeRatio: Math.round(sharpe * 100) / 100,
      dailyVolatility: Math.round(stdDev * 100) / 100,
      var95Daily: Math.round(var95 * 100) / 100,
      leverageExposure: Math.round(leverageExposure * 100) / 100,
      fundingCost7d: Math.round(fundingCost7d * 100) / 100,
      fundingCost30d: Math.round(fundingCost30d * 100) / 100,
      largestSingleLoss: Math.round(largestLoss * 100) / 100,
      largestSingleWin: Math.round(largestWin * 100) / 100,
      openPositionsCount: openTrades.length,
    },
    equityCurve: equityCurve.slice(-60),
    concentration,
    exchangeBreakdown: Object.entries(exchangeBreakdown).map(([exchange, d]) => ({
      exchange,
      pnl: Math.round(d.pnl * 100) / 100,
      fees: Math.round(d.fees * 100) / 100,
      trades: d.trades,
    })),
    instrumentBreakdown: Object.entries(instrumentBreakdown).map(([type, d]) => ({
      type,
      pnl: Math.round(d.pnl * 100) / 100,
      trades: d.trades,
    })),
  });
});

export default router;
