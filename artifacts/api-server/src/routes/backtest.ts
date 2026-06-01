import { Router, type IRouter } from "express";

const router: IRouter = Router();

interface BacktestParams {
  symbol: string;
  strategy: "sma_crossover" | "rsi_mean_revert";
  fastPeriod: number;
  slowPeriod: number;
  initialCapital: number;
  days: number;
}

function parseBacktestParams(q: Record<string, unknown>): BacktestParams | { error: string } {
  const symbol = typeof q.symbol === "string" ? q.symbol.toUpperCase() : "BTCUSDT";
  const strategy = q.strategy === "rsi_mean_revert" ? "rsi_mean_revert" : "sma_crossover";
  const fastPeriod = Math.max(2, Math.min(50, parseInt(String(q.fastPeriod ?? "10")) || 10));
  const slowPeriod = Math.max(5, Math.min(200, parseInt(String(q.slowPeriod ?? "30")) || 30));
  const initialCapital = Math.max(100, Math.min(1_000_000, parseFloat(String(q.initialCapital ?? "10000")) || 10000));
  const days = Math.max(30, Math.min(365, parseInt(String(q.days ?? "90")) || 90));
  if (fastPeriod >= slowPeriod && strategy === "sma_crossover") {
    return { error: "fastPeriod must be less than slowPeriod for SMA crossover." };
  }
  return { symbol, strategy, fastPeriod, slowPeriod, initialCapital, days };
}

async function fetchKlines(symbol: string, days: number): Promise<{ time: number; open: number; high: number; low: number; close: number; volume: number }[]> {
  const limit = Math.min(days, 500);
  const endTime = Date.now();
  const startTime = endTime - days * 24 * 60 * 60 * 1000;
  try {
    const resp = await fetch(
      `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1d&startTime=${startTime}&endTime=${endTime}&limit=${limit}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!resp.ok) return [];
    const raw = await resp.json() as [number, string, string, string, string, string][];
    return raw.map(([time, open, high, low, close, volume]) => ({
      time,
      open: parseFloat(open),
      high: parseFloat(high),
      low: parseFloat(low),
      close: parseFloat(close),
      volume: parseFloat(volume),
    }));
  } catch {
    return [];
  }
}

function sma(prices: number[], period: number, idx: number): number | null {
  if (idx < period - 1) return null;
  const slice = prices.slice(idx - period + 1, idx + 1);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function rsi(prices: number[], period: number, idx: number): number | null {
  if (idx < period) return null;
  let gains = 0, losses = 0;
  for (let i = idx - period + 1; i <= idx; i++) {
    const diff = prices[i] - prices[i - 1];
    if (diff > 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

router.get("/backtest", async (req, res): Promise<void> => {
  const parsed = parseBacktestParams(req.query as Record<string, unknown>);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const { symbol, strategy, fastPeriod, slowPeriod, initialCapital, days } = parsed;
  const candles = await fetchKlines(symbol, days);

  if (candles.length < slowPeriod + 5) {
    res.status(422).json({ error: `Not enough data. Need at least ${slowPeriod + 5} candles, got ${candles.length}.` });
    return;
  }

  const closes = candles.map((c) => c.close);
  const equity: { date: string; equity: number; price: number }[] = [];
  const backtestTrades: { date: string; action: "buy" | "sell"; price: number; pnl: number }[] = [];

  let capital = initialCapital;
  let position = 0; // number of units held
  let entryPrice = 0;
  let peakEquity = initialCapital;
  let maxDrawdown = 0;
  let wins = 0, losses = 0;
  let totalPnl = 0;
  let totalFees = 0;
  const FEE_RATE = 0.001; // 0.1% per trade

  for (let i = 0; i < candles.length; i++) {
    const date = new Date(candles[i].time).toISOString().split("T")[0];
    const price = closes[i];

    let signal: "buy" | "sell" | null = null;

    if (strategy === "sma_crossover") {
      const fast = sma(closes, fastPeriod, i);
      const fastPrev = sma(closes, fastPeriod, i - 1);
      const slow = sma(closes, slowPeriod, i);
      const slowPrev = sma(closes, slowPeriod, i - 1);

      if (fast != null && slow != null && fastPrev != null && slowPrev != null) {
        if (fastPrev < slowPrev && fast > slow) signal = "buy";
        if (fastPrev > slowPrev && fast < slow) signal = "sell";
      }
    } else if (strategy === "rsi_mean_revert") {
      const r = rsi(closes, fastPeriod, i);
      if (r != null) {
        if (r < 30 && position === 0) signal = "buy";
        if (r > 70 && position > 0) signal = "sell";
      }
    }

    if (signal === "buy" && position === 0 && capital > 0) {
      const fee = capital * FEE_RATE;
      totalFees += fee;
      position = (capital - fee) / price;
      entryPrice = price;
      capital = 0;
      backtestTrades.push({ date, action: "buy", price, pnl: 0 });
    } else if (signal === "sell" && position > 0) {
      const grossValue = position * price;
      const fee = grossValue * FEE_RATE;
      totalFees += fee;
      const pnl = grossValue - fee - position * entryPrice;
      capital = grossValue - fee;
      totalPnl += pnl;
      if (pnl > 0) wins++;
      else losses++;
      backtestTrades.push({ date, action: "sell", price, pnl: Math.round(pnl * 100) / 100 });
      position = 0;
      entryPrice = 0;
    }

    const currentEquity = capital + position * price;
    if (currentEquity > peakEquity) peakEquity = currentEquity;
    const dd = peakEquity > 0 ? ((peakEquity - currentEquity) / peakEquity) * 100 : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;

    equity.push({
      date,
      equity: Math.round(currentEquity * 100) / 100,
      price: Math.round(price * 100) / 100,
    });
  }

  // Close any open position at last price
  const finalEquity = capital + position * closes[closes.length - 1];
  const totalReturn = ((finalEquity - initialCapital) / initialCapital) * 100;
  const winRate = (wins + losses) > 0 ? (wins / (wins + losses)) * 100 : 0;

  // B&H return
  const buyHoldReturn = ((closes[closes.length - 1] - closes[0]) / closes[0]) * 100;

  // Sharpe (simplified)
  const dailyReturns = equity.slice(1).map((e, i) =>
    equity[i].equity > 0 ? (e.equity - equity[i].equity) / equity[i].equity : 0
  );
  const meanReturn = dailyReturns.reduce((a, b) => a + b, 0) / (dailyReturns.length || 1);
  const stdReturn = Math.sqrt(
    dailyReturns.reduce((a, b) => a + (b - meanReturn) ** 2, 0) / (dailyReturns.length || 1)
  );
  const sharpe = stdReturn > 0 ? (meanReturn / stdReturn) * Math.sqrt(365) : 0;

  res.json({
    params: { symbol, strategy, fastPeriod, slowPeriod, initialCapital, days },
    summary: {
      finalEquity: Math.round(finalEquity * 100) / 100,
      totalReturn: Math.round(totalReturn * 100) / 100,
      buyHoldReturn: Math.round(buyHoldReturn * 100) / 100,
      totalPnl: Math.round(totalPnl * 100) / 100,
      totalFees: Math.round(totalFees * 100) / 100,
      maxDrawdownPct: Math.round(maxDrawdown * 100) / 100,
      sharpeRatio: Math.round(sharpe * 100) / 100,
      winRate: Math.round(winRate * 100) / 100,
      totalTrades: backtestTrades.length,
      wins,
      losses,
    },
    equityCurve: equity,
    trades: backtestTrades,
    disclaimer: "Backtesting uses past data and does not guarantee future results. This is for educational purposes only, not financial advice.",
  });
});

export default router;
