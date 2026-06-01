import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend,
} from "recharts";
import { DollarSign, TrendingUp, TrendingDown, Receipt, BarChart2, Info, Shield } from "lucide-react";

type Period = "month" | "quarter" | "year" | "all";

interface IncomeData {
  period: string;
  grossRevenue: number;
  tradingLosses: number;
  grossProfit: number;
  tradingFees: number;
  fundingFees: number;
  otherCosts: number;
  totalExpenses: number;
  netPnl: number;
  tradeCount: number;
  tradingDays: number;
  avgFeePerTrade: number;
  feeAsPctOfGross: number;
  byExchange: { exchange: string; grossPnl: number; fees: number; netPnl: number; trades: number }[];
  byInstrument: { type: string; grossPnl: number; fees: number; netPnl: number; trades: number }[];
  monthly: { month: string; revenue: number; losses: number; fees: number; net: number }[];
  leverageAnalysis?: {
    avgLeverage: number;
    leveragedTradeCount: number;
    totalMarginUsed: number;
    fundingRateCosts: number;
    returnOnMargin: number;
  };
}

function fmt$(n: number, abs = false): string {
  const v = abs ? Math.abs(n) : n;
  const absV = Math.abs(v);
  const s = absV >= 1000 ? `${(absV / 1000).toFixed(1)}k` : absV.toFixed(2);
  if (abs) return `$${s}`;
  return (v < 0 ? "-$" : "$") + s;
}

function StatCard({ label, value, sub, positive, negative, icon: Icon }: {
  label: string; value: string; sub?: string;
  positive?: boolean; negative?: boolean;
  icon: React.ElementType;
}) {
  return (
    <div className={cn(
      "bg-card border rounded-xl p-5 space-y-2",
      positive ? "border-emerald-500/30" : negative ? "border-red-500/30" : "border-border",
    )}>
      <div className="flex items-center gap-2">
        <Icon className={cn("h-4 w-4", positive ? "text-emerald-400" : negative ? "text-red-400" : "text-primary")} />
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</span>
      </div>
      <p className={cn(
        "text-2xl font-bold",
        positive ? "text-emerald-400" : negative ? "text-red-400" : "text-foreground",
      )}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

const INCOME_COLORS = {
  revenue: "#34d399",
  losses: "#f87171",
  fees: "#fb923c",
  net: "#60a5fa",
};

export default function IncomeStatement() {
  const [period, setPeriod] = useState<Period>("month");

  const { data, isLoading } = useQuery<IncomeData>({
    queryKey: ["income-statement", period],
    queryFn: () => fetch(`/api/tba/income-statement?period=${period}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const PERIODS: { key: Period; label: string }[] = [
    { key: "month", label: "This Month" },
    { key: "quarter", label: "Quarter" },
    { key: "year", label: "This Year" },
    { key: "all", label: "All Time" },
  ];

  return (
    <div className="space-y-8 pb-20">
      <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Income Statement</h1>
          <p className="text-muted-foreground text-sm mt-1">Detailed trading P&L with all fee categories</p>
        </div>
        <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-1 self-start">
          {PERIODS.map(p => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className={cn(
                "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                period === p.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-28 w-full rounded-xl" />)}
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : !data ? (
        <div className="text-center py-20 text-muted-foreground text-sm">No trading data found.</div>
      ) : (
        <div className="space-y-8">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              label="Gross P&L"
              value={fmt$(data.grossProfit)}
              sub={`${data.tradeCount} trades · ${data.tradingDays}d`}
              positive={data.grossProfit > 0}
              negative={data.grossProfit < 0}
              icon={TrendingUp}
            />
            <StatCard
              label="Total Expenses"
              value={`-${fmt$(data.totalExpenses, true)}`}
              sub={`${(data.feeAsPctOfGross * 100).toFixed(1)}% of gross P&L`}
              negative
              icon={Receipt}
            />
            <StatCard
              label="Net P&L"
              value={fmt$(data.netPnl)}
              sub="After all fees & costs"
              positive={data.netPnl > 0}
              negative={data.netPnl < 0}
              icon={DollarSign}
            />
            <StatCard
              label="Avg Fee / Trade"
              value={fmt$(data.avgFeePerTrade, true)}
              sub={`${data.tradeCount} total trades`}
              icon={BarChart2}
            />
          </div>

          {/* Income Statement Table */}
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border bg-muted/20 flex items-center gap-2">
              <Receipt className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">Detailed Breakdown</h2>
            </div>
            <div className="divide-y divide-border/50">
              {/* Revenue section */}
              <div className="px-5 py-2.5 bg-emerald-500/5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Trading Revenue</p>
              </div>
              <div className="px-5 py-3 flex justify-between items-center">
                <div>
                  <p className="text-sm font-medium">Winning Trades Gross P&L</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Sum of realized gains before fees</p>
                </div>
                <p className="text-sm font-bold text-emerald-400">+{fmt$(data.grossRevenue, true)}</p>
              </div>
              <div className="px-5 py-3 flex justify-between items-center">
                <div>
                  <p className="text-sm font-medium">Losing Trades Gross P&L</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Sum of realized losses before fees</p>
                </div>
                <p className="text-sm font-bold text-red-400">-{fmt$(Math.abs(data.tradingLosses), true)}</p>
              </div>
              <div className="px-5 py-3.5 flex justify-between items-center bg-muted/10">
                <p className="text-sm font-bold">Gross Profit</p>
                <p className={cn("text-sm font-bold", data.grossProfit >= 0 ? "text-emerald-400" : "text-red-400")}>
                  {fmt$(data.grossProfit)}
                </p>
              </div>

              {/* Expenses section */}
              <div className="px-5 py-2.5 bg-red-500/5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-red-400">Operating Expenses</p>
              </div>
              <div className="px-5 py-3 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <div>
                    <p className="text-sm font-medium">Trading Fees (Maker/Taker)</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Exchange commissions on all trades</p>
                  </div>
                </div>
                <p className="text-sm font-bold text-red-400">-{fmt$(data.tradingFees, true)}</p>
              </div>
              {data.fundingFees > 0 && (
                <div className="px-5 py-3 flex justify-between items-center">
                  <div>
                    <p className="text-sm font-medium">Funding Fees</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Perpetual futures funding payments</p>
                  </div>
                  <p className="text-sm font-bold text-red-400">-{fmt$(data.fundingFees, true)}</p>
                </div>
              )}
              {data.otherCosts > 0 && (
                <div className="px-5 py-3 flex justify-between items-center">
                  <div>
                    <p className="text-sm font-medium">Other Costs</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Slippage, conversion fees, etc.</p>
                  </div>
                  <p className="text-sm font-bold text-red-400">-{fmt$(data.otherCosts, true)}</p>
                </div>
              )}
              <div className="px-5 py-3.5 flex justify-between items-center bg-muted/10">
                <p className="text-sm font-bold">Total Expenses</p>
                <p className="text-sm font-bold text-red-400">-{fmt$(data.totalExpenses, true)}</p>
              </div>

              {/* Net */}
              <div className="px-5 py-4 flex justify-between items-center bg-primary/5 border-t-2 border-primary/20">
                <div>
                  <p className="text-base font-bold">Net Trading Income</p>
                  <p className="text-xs text-muted-foreground">Gross Profit − Total Expenses</p>
                </div>
                <p className={cn("text-xl font-bold", data.netPnl >= 0 ? "text-emerald-400" : "text-red-400")}>
                  {fmt$(data.netPnl)}
                </p>
              </div>
            </div>
          </div>

          {/* Monthly chart */}
          {data.monthly.length > 1 && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Monthly Breakdown</h2>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={data.monthly} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} width={48} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="bg-popover border border-border rounded-lg p-3 text-xs space-y-1 shadow-lg">
                          <p className="font-semibold">{label}</p>
                          {payload.map((p: any) => (
                            <div key={p.name} className="flex justify-between gap-4">
                              <span style={{ color: p.fill }}>{p.name}</span>
                              <span className="font-mono">${Math.abs(p.value).toFixed(0)}</span>
                            </div>
                          ))}
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="revenue" name="Revenue" fill={INCOME_COLORS.revenue} radius={[2,2,0,0]} maxBarSize={24} />
                  <Bar dataKey="losses" name="Losses" fill={INCOME_COLORS.losses} radius={[2,2,0,0]} maxBarSize={24} />
                  <Bar dataKey="fees" name="Fees" fill={INCOME_COLORS.fees} radius={[2,2,0,0]} maxBarSize={24} />
                  <Bar dataKey="net" name="Net" fill={INCOME_COLORS.net} radius={[2,2,0,0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-6">
            {/* By Exchange */}
            {data.byExchange.length > 0 && (
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-border bg-muted/20">
                  <h2 className="text-sm font-semibold">By Exchange</h2>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/40 bg-muted/10">
                      <th className="text-start px-4 py-2 font-medium text-muted-foreground">Exchange</th>
                      <th className="text-end px-3 py-2 font-medium text-muted-foreground">Trades</th>
                      <th className="text-end px-3 py-2 font-medium text-muted-foreground">Fees</th>
                      <th className="text-end px-4 py-2 font-medium text-muted-foreground">Net P&L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byExchange.map(row => (
                      <tr key={row.exchange} className="border-b border-border/30 last:border-0 hover:bg-muted/10">
                        <td className="px-4 py-2.5 font-medium">{row.exchange || "Unknown"}</td>
                        <td className="text-end px-3 py-2.5">{row.trades}</td>
                        <td className="text-end px-3 py-2.5 text-red-400">-{fmt$(row.fees, true)}</td>
                        <td className={cn("text-end px-4 py-2.5 font-bold", row.netPnl >= 0 ? "text-emerald-400" : "text-red-400")}>
                          {fmt$(row.netPnl)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* By Instrument */}
            {data.byInstrument.length > 0 && (
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-border bg-muted/20">
                  <h2 className="text-sm font-semibold">By Instrument Type</h2>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/40 bg-muted/10">
                      <th className="text-start px-4 py-2 font-medium text-muted-foreground">Type</th>
                      <th className="text-end px-3 py-2 font-medium text-muted-foreground">Trades</th>
                      <th className="text-end px-3 py-2 font-medium text-muted-foreground">Fees</th>
                      <th className="text-end px-4 py-2 font-medium text-muted-foreground">Net P&L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byInstrument.map(row => (
                      <tr key={row.type} className="border-b border-border/30 last:border-0 hover:bg-muted/10">
                        <td className="px-4 py-2.5 font-medium capitalize">{row.type}</td>
                        <td className="text-end px-3 py-2.5">{row.trades}</td>
                        <td className="text-end px-3 py-2.5 text-red-400">-{fmt$(row.fees, true)}</td>
                        <td className={cn("text-end px-4 py-2.5 font-bold", row.netPnl >= 0 ? "text-emerald-400" : "text-red-400")}>
                          {fmt$(row.netPnl)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Leverage & Margin Analysis */}
          {data.leverageAnalysis && data.leverageAnalysis.leveragedTradeCount > 0 && (
            <div className="bg-card border border-amber-500/20 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-semibold">Leverage & Margin Analysis</h2>
              </div>
              <div className="grid sm:grid-cols-4 gap-4 text-sm">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Avg Leverage</p>
                  <p className={cn("text-lg font-bold",
                    data.leverageAnalysis.avgLeverage <= 3 ? "text-emerald-400" :
                    data.leverageAnalysis.avgLeverage <= 10 ? "text-amber-400" : "text-red-400"
                  )}>
                    {data.leverageAnalysis.avgLeverage}x
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {data.leverageAnalysis.leveragedTradeCount} leveraged trade{data.leverageAnalysis.leveragedTradeCount !== 1 ? "s" : ""}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Total Margin Used</p>
                  <p className="text-lg font-bold text-blue-400">{fmt$(data.leverageAnalysis.totalMarginUsed, true)}</p>
                  <p className="text-xs text-muted-foreground">Capital deployed as margin</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Funding Rate Costs</p>
                  <p className="text-lg font-bold text-red-400">
                    {data.leverageAnalysis.fundingRateCosts > 0 ? `-${fmt$(data.leverageAnalysis.fundingRateCosts, true)}` : "$0"}
                  </p>
                  <p className="text-xs text-muted-foreground">Perpetual futures funding</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Return on Margin</p>
                  <p className={cn("text-lg font-bold",
                    data.leverageAnalysis.returnOnMargin >= 0 ? "text-emerald-400" : "text-red-400"
                  )}>
                    {data.leverageAnalysis.returnOnMargin >= 0 ? "+" : ""}{data.leverageAnalysis.returnOnMargin}%
                  </p>
                  <p className="text-xs text-muted-foreground">Net P&L / margin used</p>
                </div>
              </div>
              {data.leverageAnalysis.avgLeverage > 10 && (
                <div className="flex items-start gap-2 p-3 bg-red-500/10 rounded-lg border border-red-500/20">
                  <Info className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
                  <div className="text-xs text-red-300">
                    <p className="font-semibold">High Leverage Warning</p>
                    <p className="text-red-400/80 mt-0.5">Your average leverage exceeds 10x. A 10% adverse move would wipe out your margin. Consider reducing position sizes or using stop-losses.</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Fee efficiency tips */}
          <div className="bg-card border border-primary/20 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">Fee Efficiency Analysis</h2>
            </div>
            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Fees as % of Gross P&L</p>
                <p className={cn("text-lg font-bold", data.feeAsPctOfGross > 0.5 ? "text-red-400" : data.feeAsPctOfGross > 0.2 ? "text-amber-400" : "text-emerald-400")}>
                  {(data.feeAsPctOfGross * 100).toFixed(1)}%
                </p>
                <p className="text-xs text-muted-foreground">
                  {data.feeAsPctOfGross > 0.5 ? "Fees are consuming over 50% of gross — reduce frequency or switch to maker orders" :
                   data.feeAsPctOfGross > 0.2 ? "Fees are meaningful — optimize your execution" :
                   "Fee efficiency is good"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Avg Fee per Trade</p>
                <p className="text-lg font-bold">{fmt$(data.avgFeePerTrade, true)}</p>
                <p className="text-xs text-muted-foreground">Use maker orders to reduce fees by 30-50%</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Trading Days</p>
                <p className="text-lg font-bold">{data.tradingDays}</p>
                <p className="text-xs text-muted-foreground">
                  {(data.tradeCount / Math.max(data.tradingDays, 1)).toFixed(1)} avg trades/day
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
