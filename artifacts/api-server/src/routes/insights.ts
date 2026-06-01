import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { GetInsightsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/insights", async (_req, res): Promise<void> => {
  const allTrades = await db.select().from(tradesTable);
  const closedTrades = allTrades
    .filter((t) => !t.isOpen && t.realizedPnl != null)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const insights: {
    id: string;
    type: string;
    severity: string;
    title: string;
    description: string;
    metric?: string;
    metricValue?: string;
  }[] = [];

  if (closedTrades.length === 0) {
    insights.push({
      id: "no-data",
      type: "behavior",
      severity: "info",
      title: "No closed trades yet",
      description: "Import your trade history or add trades manually to start seeing personalized insights.",
    });
    res.json(GetInsightsResponse.parse({ insights, generatedAt: new Date().toISOString() }));
    return;
  }

  const wins = closedTrades.filter((t) => (t.realizedPnl ?? 0) > 0);
  const losses = closedTrades.filter((t) => (t.realizedPnl ?? 0) < 0);
  const winRate = (wins.length / closedTrades.length) * 100;
  const avgWin = wins.length > 0 ? wins.reduce((s, t) => s + (t.realizedPnl ?? 0), 0) / wins.length : 0;
  const avgLoss = losses.length > 0 ? Math.abs(losses.reduce((s, t) => s + (t.realizedPnl ?? 0), 0) / losses.length) : 0;
  const totalPnl = closedTrades.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);
  const totalFees = closedTrades.reduce((s, t) => s + (t.fees ?? 0), 0);

  // 1. Win Rate
  insights.push({
    id: "win-rate",
    type: "trend",
    severity: winRate >= 50 ? "positive" : "warning",
    title: `Win rate: ${winRate.toFixed(1)}%`,
    description:
      winRate >= 60
        ? "Strong win rate. Keep consistent with your strategy and avoid overtrading."
        : winRate >= 50
        ? "Slightly above breakeven. Consider refining your entry criteria for higher-probability setups."
        : "Win rate below 50%. Focus on high-probability setups, tighten stop losses, or increase your reward targets.",
    metric: "Win Rate",
    metricValue: `${winRate.toFixed(1)}%`,
  });

  // 2. Risk/Reward
  if (avgWin > 0 && avgLoss > 0) {
    const rr = avgWin / avgLoss;
    insights.push({
      id: "risk-reward",
      type: "behavior",
      severity: rr >= 1.5 ? "positive" : rr >= 1 ? "info" : "warning",
      title: `Risk/reward ratio: ${rr.toFixed(2)}x`,
      description:
        rr >= 2
          ? "Excellent R/R ratio. Your winners significantly outpace your losers — this is sustainable over time."
          : rr >= 1.5
          ? "Good R/R ratio. You are letting winners run while cutting losses. Consider pushing targets higher."
          : rr >= 1
          ? "Average win barely exceeds average loss. Look for higher-reward setups or hold winners longer."
          : "Average loss exceeds average win. This is unsustainable long-term. Tighten stops or widen targets.",
      metric: "Avg Win / Avg Loss",
      metricValue: `${rr.toFixed(2)}x`,
    });
  }

  // 3. Fee drain
  if (totalPnl !== 0) {
    const feePct = Math.abs(totalFees / Math.abs(totalPnl)) * 100;
    if (feePct > 10) {
      insights.push({
        id: "high-fees",
        type: "risk",
        severity: feePct > 20 ? "warning" : "info",
        title: `Fee drag: ${feePct.toFixed(1)}% of gross PnL`,
        description:
          feePct > 20
            ? `Fees are consuming over 20% of your gross PnL ($${totalFees.toFixed(2)} total). Reduce trade frequency, use maker orders, or switch to lower-fee tiers.`
            : `Fees represent ${feePct.toFixed(1)}% of gross PnL. Consider using limit orders (maker fees) to reduce this drag.`,
        metric: "Fees / Gross PnL",
        metricValue: `${feePct.toFixed(1)}%`,
      });
    }
  }

  // 4. Overtrading detection (more than 3 trades/day on average)
  const days = closedTrades.length > 0
    ? Math.max(1, Math.ceil((new Date(closedTrades[closedTrades.length - 1].timestamp).getTime() - new Date(closedTrades[0].timestamp).getTime()) / 86400000))
    : 1;
  const tradesPerDay = closedTrades.length / days;
  if (tradesPerDay > 3) {
    insights.push({
      id: "overtrading",
      type: "behavior",
      severity: "warning",
      title: `High trading frequency: ${tradesPerDay.toFixed(1)} trades/day`,
      description: `You average over ${tradesPerDay.toFixed(1)} trades per day. High frequency often leads to excessive fees and emotionally-driven entries. Consider a more selective, rules-based approach.`,
      metric: "Avg Trades/Day",
      metricValue: `${tradesPerDay.toFixed(1)}`,
    });
  }

  // 5. Funding cost alert
  const futuresTrades = allTrades.filter((t) => t.instrumentType === "futures" && t.fundingRate != null);
  if (futuresTrades.length > 0) {
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
    const twoWeeksAgo = new Date(); twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    const recentFunding = futuresTrades
      .filter((t) => new Date(t.timestamp) >= weekAgo)
      .reduce((s, t) => s + Math.abs((t.fundingRate ?? 0)) * t.positionSize * t.entryPrice, 0);
    const prevFunding = futuresTrades
      .filter((t) => new Date(t.timestamp) >= twoWeeksAgo && new Date(t.timestamp) < weekAgo)
      .reduce((s, t) => s + Math.abs((t.fundingRate ?? 0)) * t.positionSize * t.entryPrice, 0);

    if (recentFunding > 0) {
      const changePct = prevFunding > 0 ? ((recentFunding - prevFunding) / prevFunding) * 100 : 100;
      if (changePct > 20 || recentFunding > 50) {
        insights.push({
          id: "funding-alert",
          type: "risk",
          severity: "warning",
          title: `Funding cost ${changePct > 0 ? "up" : "down"} ${Math.abs(changePct).toFixed(0)}% this week`,
          description:
            `Your 7-day funding cost is $${recentFunding.toFixed(2)}. ${recentFunding > 50 ? "This is significant — consider whether carry exceeds your edge." : "Monitor closely as this can erode profits in trending markets with high open interest."} When funding rates are extreme, they may signal crowded trades and imminent reversals.`,
          metric: "7-Day Funding Cost",
          metricValue: `$${recentFunding.toFixed(2)}`,
        });
      }
    }
  }

  // 6. Disposition effect (behavioral)
  if (wins.length >= 3 && losses.length >= 3) {
    insights.push({
      id: "disposition-effect",
      type: "behavior",
      severity: "info",
      title: "Watch for the disposition effect",
      description:
        "Traders often close profitable positions too early (to 'lock in gains') and hold losing ones too long ('waiting for breakeven'). Review your exit strategy: are you cutting winners and riding losers?",
    });
  }

  // 7. Best exchange concentration
  if (closedTrades.length >= 5) {
    const exchangeBreakdown: Record<string, number> = {};
    for (const t of closedTrades) {
      exchangeBreakdown[t.exchange] = (exchangeBreakdown[t.exchange] ?? 0) + (t.realizedPnl ?? 0);
    }
    const sorted = Object.entries(exchangeBreakdown).sort(([, a], [, b]) => b - a);
    const bestExchange = sorted[0];
    const worstExchange = sorted[sorted.length - 1];
    if (bestExchange && bestExchange[1] > 0) {
      insights.push({
        id: "best-exchange",
        type: "opportunity",
        severity: "positive",
        title: `Top performance on ${bestExchange[0].charAt(0).toUpperCase() + bestExchange[0].slice(1)}`,
        description: `Your realized PnL is strongest on ${bestExchange[0]}${worstExchange && worstExchange[1] < 0 ? `, while ${worstExchange[0]} shows losses` : ""}. Concentrate where you have an edge. AI data used: exchange × PnL breakdown. Not financial advice.`,
        metric: "Best Exchange PnL",
        metricValue: `$${bestExchange[1].toFixed(2)}`,
      });
    }
  }

  // 8. Carry trade opportunity (when futures are in backwardation/contango signal)
  const recentFuturesFunding = futuresTrades
    .filter((t) => {
      const day3 = new Date(); day3.setDate(day3.getDate() - 3);
      return new Date(t.timestamp) >= day3 && (t.fundingRate ?? 0) > 0.001;
    });
  if (recentFuturesFunding.length >= 2) {
    insights.push({
      id: "carry-opportunity",
      type: "opportunity",
      severity: "info",
      title: "Potential carry trade opportunity",
      description:
        "Funding rates in your recent futures trades are elevated (> 0.1%). When longs pay shorts, a delta-neutral carry trade (long spot + short perp) can capture funding payments. Disclaimer: carries liquidation risk — manage carefully. Not financial advice.",
      metric: "Avg Funding Rate",
      metricValue: `${(recentFuturesFunding.reduce((s, t) => s + (t.fundingRate ?? 0), 0) / recentFuturesFunding.length * 100).toFixed(3)}%`,
    });
  }

  // 9. Diversification check
  const assetCount = new Set(closedTrades.map((t) => t.asset)).size;
  if (assetCount === 1 && closedTrades.length > 5) {
    insights.push({
      id: "concentration-risk",
      type: "risk",
      severity: "warning",
      title: "High concentration in single asset",
      description:
        `All ${closedTrades.length} of your closed trades are in the same asset. Consider diversifying across uncorrelated assets to reduce drawdown risk during adverse moves. AI data: asset distribution analysis. Not financial advice.`,
      metric: "Unique Assets Traded",
      metricValue: `${assetCount}`,
    });
  }

  // 10. Volatility sizing suggestion
  const recentPnls = closedTrades.slice(-10).map((t) => t.realizedPnl ?? 0);
  if (recentPnls.length >= 5) {
    const mean = recentPnls.reduce((a, b) => a + b, 0) / recentPnls.length;
    const std = Math.sqrt(recentPnls.reduce((a, b) => a + (b - mean) ** 2, 0) / recentPnls.length);
    const cv = mean !== 0 ? Math.abs(std / mean) : 0;
    if (cv > 2) {
      insights.push({
        id: "sizing-inconsistency",
        type: "behavior",
        severity: "warning",
        title: "Inconsistent position sizing detected",
        description:
          `Your recent PnL variance is very high (CV: ${cv.toFixed(1)}x), suggesting inconsistent position sizes or stop levels. Consider using a fixed % risk per trade (e.g. 1–2% of portfolio) to smooth your equity curve. Not financial advice.`,
        metric: "PnL Coefficient of Variation",
        metricValue: `${cv.toFixed(1)}x`,
      });
    }
  }

  res.json(GetInsightsResponse.parse({ insights, generatedAt: new Date().toISOString() }));
});

export default router;
