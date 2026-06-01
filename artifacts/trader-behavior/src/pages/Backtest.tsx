import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Legend,
  BarChart, Bar, Cell,
} from "recharts";
import { Play, AlertTriangle, TrendingUp, TrendingDown, Trophy, BarChart2, Zap } from "lucide-react";

const STRATEGIES = [
  { value: "sma_crossover", label: "SMA Crossover", desc: "Buy when fast SMA crosses above slow SMA, sell when it crosses below" },
  { value: "rsi_mean_revert", label: "RSI Mean Reversion", desc: "Buy when RSI < 30 (oversold), sell when RSI > 70 (overbought)" },
];

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"];

function fmt(n: number) {
  return `$${Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function pnlColor(v: number) {
  return v >= 0 ? "text-emerald-400" : "text-red-400";
}

interface BacktestParams {
  symbol: string;
  strategy: string;
  fastPeriod: number;
  slowPeriod: number;
  initialCapital: number;
  days: number;
}

interface BacktestResult {
  summary: {
    finalEquity: number;
    totalReturn: number;
    buyHoldReturn: number;
    totalPnl: number;
    totalFees: number;
    maxDrawdownPct: number;
    sharpeRatio: number;
    winRate: number;
    totalTrades: number;
    wins: number;
    losses: number;
  };
  equityCurve: { date: string; equity: number; price: number }[];
  trades: { date: string; action: "buy" | "sell"; price: number; pnl: number }[];
  disclaimer: string;
}

export default function Backtest() {
  const [params, setParams] = useState<BacktestParams>({
    symbol: "BTCUSDT",
    strategy: "sma_crossover",
    fastPeriod: 10,
    slowPeriod: 30,
    initialCapital: 10000,
    days: 90,
  });
  const [enabled, setEnabled] = useState(false);
  const [runKey, setRunKey] = useState(0);

  const { data, isLoading, error } = useQuery<BacktestResult>({
    queryKey: ["backtest", params, runKey],
    queryFn: async () => {
      const qs = new URLSearchParams({
        symbol: params.symbol,
        strategy: params.strategy,
        fastPeriod: String(params.fastPeriod),
        slowPeriod: String(params.slowPeriod),
        initialCapital: String(params.initialCapital),
        days: String(params.days),
      });
      const r = await fetch(`/api/backtest?${qs}`);
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? `Error ${r.status}`);
      }
      return r.json();
    },
    enabled,
    staleTime: Infinity,
    retry: false,
  });

  const strategy = STRATEGIES.find((s) => s.value === params.strategy);

  const handleRun = () => {
    setRunKey((k) => k + 1);
    setEnabled(true);
  };

  const sellTrades = data?.trades.filter((t) => t.action === "sell") ?? [];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">Backtesting Sandbox</h1>
          <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">Pro</span>
        </div>
        <p className="text-muted-foreground text-sm mt-1">
          Run algorithmic strategies against historical market data. Uses Binance daily candles (public API).
        </p>
      </div>

      {/* Config panel */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="text-sm font-semibold mb-4">Strategy Configuration</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs mb-1.5 block">Symbol</Label>
            <Select value={params.symbol} onValueChange={(v) => setParams((p) => ({ ...p, symbol: v }))}>
              <SelectTrigger data-testid="bt-symbol"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SYMBOLS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs mb-1.5 block">Strategy</Label>
            <Select value={params.strategy} onValueChange={(v) => setParams((p) => ({ ...p, strategy: v }))}>
              <SelectTrigger data-testid="bt-strategy"><SelectValue /></SelectTrigger>
              <SelectContent>
                {STRATEGIES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs mb-1.5 block">Period (days)</Label>
            <Select value={String(params.days)} onValueChange={(v) => setParams((p) => ({ ...p, days: parseInt(v) }))}>
              <SelectTrigger data-testid="bt-days"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30 days</SelectItem>
                <SelectItem value="90">90 days</SelectItem>
                <SelectItem value="180">180 days</SelectItem>
                <SelectItem value="365">1 year</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs mb-1.5 block">
              {params.strategy === "sma_crossover" ? "Fast SMA Period" : "RSI Period"}
            </Label>
            <Input
              type="number"
              min={2}
              max={50}
              value={params.fastPeriod}
              onChange={(e) => setParams((p) => ({ ...p, fastPeriod: parseInt(e.target.value) || 10 }))}
              data-testid="bt-fast"
            />
          </div>
          {params.strategy === "sma_crossover" && (
            <div>
              <Label className="text-xs mb-1.5 block">Slow SMA Period</Label>
              <Input
                type="number"
                min={5}
                max={200}
                value={params.slowPeriod}
                onChange={(e) => setParams((p) => ({ ...p, slowPeriod: parseInt(e.target.value) || 30 }))}
                data-testid="bt-slow"
              />
            </div>
          )}
          <div>
            <Label className="text-xs mb-1.5 block">Initial Capital ($)</Label>
            <Input
              type="number"
              min={100}
              value={params.initialCapital}
              onChange={(e) => setParams((p) => ({ ...p, initialCapital: parseFloat(e.target.value) || 10000 }))}
              data-testid="bt-capital"
            />
          </div>
        </div>

        {strategy && (
          <p className="text-xs text-muted-foreground mt-3 italic">
            {strategy.desc}. Fee: 0.1% per trade (taker). Using public Binance daily candles.
          </p>
        )}

        <Button onClick={handleRun} disabled={isLoading} className="mt-4 w-full md:w-auto" data-testid="bt-run">
          <Play className="w-4 h-4 me-2" />
          {isLoading ? "Running backtest…" : "Run Backtest"}
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl border border-red-400/30 bg-red-400/5 text-sm text-red-400">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {(error as Error).message}
        </div>
      )}

      {data && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Total Return", value: `${data.summary.totalReturn >= 0 ? "+" : ""}${data.summary.totalReturn.toFixed(2)}%`, icon: TrendingUp, color: pnlColor(data.summary.totalReturn) },
              { label: "vs Buy & Hold", value: `${(data.summary.totalReturn - data.summary.buyHoldReturn).toFixed(2)}%`, icon: BarChart2, color: pnlColor(data.summary.totalReturn - data.summary.buyHoldReturn) },
              { label: "Max Drawdown", value: `${data.summary.maxDrawdownPct.toFixed(1)}%`, icon: TrendingDown, color: "text-red-400" },
              { label: "Sharpe Ratio", value: data.summary.sharpeRatio.toFixed(2), icon: Zap, color: data.summary.sharpeRatio > 1 ? "text-emerald-400" : "text-amber-400" },
              { label: "Win Rate", value: `${data.summary.winRate.toFixed(1)}%`, icon: Trophy, color: data.summary.winRate >= 50 ? "text-emerald-400" : "text-red-400" },
              { label: "Final Equity", value: fmt(data.summary.finalEquity), icon: TrendingUp, color: pnlColor(data.summary.totalReturn) },
              { label: "Total PnL", value: fmt(data.summary.totalPnl), icon: BarChart2, color: pnlColor(data.summary.totalPnl) },
              { label: "Trades", value: `${data.summary.totalTrades} (${data.summary.wins}W/${data.summary.losses}L)`, icon: Trophy, color: "" },
            ].map((m) => (
              <div key={m.label} className="bg-card border border-border rounded-xl p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-muted-foreground">{m.label}</span>
                  <m.icon className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div className={cn("text-lg font-bold font-mono", m.color)}>{m.value}</div>
              </div>
            ))}
          </div>

          {/* Comparison badge */}
          <div
            className={cn(
              "flex items-center gap-3 p-3 rounded-xl border text-sm font-medium",
              data.summary.totalReturn > data.summary.buyHoldReturn
                ? "border-emerald-400/30 bg-emerald-400/5 text-emerald-400"
                : "border-amber-400/30 bg-amber-400/5 text-amber-400"
            )}
          >
            {data.summary.totalReturn > data.summary.buyHoldReturn
              ? `Strategy outperformed Buy & Hold by ${(data.summary.totalReturn - data.summary.buyHoldReturn).toFixed(2)}% over ${params.days} days.`
              : `Strategy underperformed Buy & Hold by ${Math.abs(data.summary.totalReturn - data.summary.buyHoldReturn).toFixed(2)}%. Buy & Hold returned ${data.summary.buyHoldReturn.toFixed(2)}%.`}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-card border border-border rounded-xl p-4">
              <h3 className="text-sm font-semibold mb-4">Equity Curve vs Price</h3>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={data.equityCurve}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v: string) => v.slice(5)} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number, name: string) => [fmt(v), name === "equity" ? "Portfolio" : "Asset Price"]} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line yAxisId="left" type="monotone" dataKey="equity" stroke="hsl(38 92% 50%)" strokeWidth={2} dot={false} name="equity" />
                  <Line yAxisId="right" type="monotone" dataKey="price" stroke="hsl(175 60% 35%)" strokeWidth={1} dot={false} strokeDasharray="4 2" name="price" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-card border border-border rounded-xl p-4">
              <h3 className="text-sm font-semibold mb-4">Trade PnL Distribution</h3>
              {sellTrades.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={sellTrades} barSize={14}>
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v: string) => v.slice(5)} />
                    <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `$${v}`} />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "11px" }} formatter={(v: number) => [fmt(v), "Trade PnL"]} />
                    <ReferenceLine y={0} stroke="hsl(var(--border))" />
                    <Bar dataKey="pnl" radius={[3, 3, 0, 0]}>
                      {sellTrades.map((t, i) => (
                        <Cell key={i} fill={t.pnl >= 0 ? "hsl(152 76% 40%)" : "hsl(0 84% 60%)"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">
                  No completed trades in this period
                </div>
              )}
            </div>
          </div>

          {/* Trade list */}
          {data.trades.length > 0 && (
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h3 className="text-sm font-semibold">Simulated Trades ({data.trades.length})</h3>
              </div>
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/80">
                    <tr>
                      <th className="text-start px-4 py-2 text-muted-foreground">Date</th>
                      <th className="text-start px-4 py-2 text-muted-foreground">Action</th>
                      <th className="text-end px-4 py-2 text-muted-foreground">Price</th>
                      <th className="text-end px-4 py-2 text-muted-foreground">PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.trades.map((t, i) => (
                      <tr key={i} className="border-b border-border/50 hover:bg-accent/30">
                        <td className="px-4 py-2 text-muted-foreground">{t.date}</td>
                        <td className="px-4 py-2">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-full font-semibold",
                              t.action === "buy"
                                ? "bg-emerald-400/10 text-emerald-400"
                                : "bg-red-400/10 text-red-400"
                            )}
                          >
                            {t.action.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-end font-mono">{fmt(t.price)}</td>
                        <td className={cn("px-4 py-2 text-end font-mono font-semibold", t.pnl !== 0 ? pnlColor(t.pnl) : "text-muted-foreground")}>
                          {t.pnl !== 0 ? fmt(t.pnl) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-400/20 bg-amber-400/5 text-xs text-muted-foreground">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>{data.disclaimer}</span>
          </div>
        </>
      )}

      {!data && !isLoading && (
        <div className="text-center py-16 border border-dashed border-border rounded-xl text-muted-foreground">
          <BarChart2 className="w-10 h-10 mx-auto mb-3 opacity-50" />
          <p className="text-sm">Configure your strategy above and click <strong>Run Backtest</strong> to see results.</p>
          <p className="text-xs mt-1 opacity-70">Historical data is fetched from Binance public API — no API key required.</p>
        </div>
      )}
    </div>
  );
}
