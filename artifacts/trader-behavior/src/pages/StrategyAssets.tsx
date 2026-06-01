import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Target, TrendingUp, TrendingDown, Activity, ArrowUpRight, Layers } from "lucide-react";
import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface PairStats {
  symbol: string;
  market: string;
  exchange: string;
  tradeCount: number;
  winCount: number;
  netPnl: number;
  totalFees: number;
  lastTraded: string;
}

type SortKey = "netPnl" | "tradeCount" | "winRate" | "totalFees";
type DaysFilter = 30 | 90 | 365 | 9999;

function fmt$(n: number): string {
  const abs = Math.abs(n);
  const s = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : abs.toFixed(2);
  return (n < 0 ? "-$" : "$") + s;
}

function pnlColor(pnl: number): string {
  return pnl > 0 ? "text-emerald-600 dark:text-emerald-400"
    : pnl < 0 ? "text-red-600 dark:text-red-400"
    : "text-muted-foreground";
}

function PairTable({ pairs, sortKey }: { pairs: PairStats[]; sortKey: SortKey }) {
  const sorted = useMemo(() => {
    return [...pairs].sort((a, b) => {
      if (sortKey === "netPnl") return b.netPnl - a.netPnl;
      if (sortKey === "tradeCount") return b.tradeCount - a.tradeCount;
      if (sortKey === "winRate") {
        const wa = a.tradeCount > 0 ? a.winCount / a.tradeCount : 0;
        const wb = b.tradeCount > 0 ? b.winCount / b.tradeCount : 0;
        return wb - wa;
      }
      if (sortKey === "totalFees") return b.totalFees - a.totalFees;
      return 0;
    });
  }, [pairs, sortKey]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[500px]">
        <thead>
          <tr className="border-b border-border/60">
            <th className="text-start px-4 py-2.5 text-xs text-muted-foreground font-medium">Pair</th>
            <th className="text-center px-3 py-2.5 text-xs text-muted-foreground font-medium">Trades</th>
            <th className="text-center px-3 py-2.5 text-xs text-muted-foreground font-medium">Win %</th>
            <th className="text-end px-3 py-2.5 text-xs text-muted-foreground font-medium">Gross P&L</th>
            <th className="text-end px-3 py-2.5 text-xs text-amber-600 dark:text-amber-400 font-medium">Expenses</th>
            <th className="text-end px-4 py-2.5 text-xs text-muted-foreground font-medium">Net P&L</th>
            <th className="text-end px-4 py-2.5 text-xs text-muted-foreground font-medium hidden md:table-cell">Last Trade</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p, i) => {
            const wr = p.tradeCount > 0 ? Math.round((p.winCount / p.tradeCount) * 100) : 0;
            const grossPnl = p.netPnl + p.totalFees;
            return (
              <tr key={`${p.symbol}-${i}`} className="border-b border-border/30 last:border-0 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-2.5">
                  <span className="font-semibold text-foreground">{p.symbol}</span>
                  {p.exchange && <span className="text-[10px] text-muted-foreground ms-1.5">{p.exchange}</span>}
                </td>
                <td className="text-center px-3 py-2.5 text-muted-foreground">{p.tradeCount}</td>
                <td className="text-center px-3 py-2.5">
                  <span className={cn("font-medium", wr >= 50 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500")}>
                    {wr}%
                  </span>
                </td>
                <td className={cn("text-end px-3 py-2.5 tabular-nums", pnlColor(grossPnl))}>
                  {fmt$(grossPnl)}
                </td>
                <td className="text-end px-3 py-2.5 text-amber-600 dark:text-amber-400 tabular-nums text-xs">
                  -{fmt$(p.totalFees)}
                </td>
                <td className={cn("text-end px-4 py-2.5 font-semibold tabular-nums", pnlColor(p.netPnl))}>
                  {fmt$(p.netPnl)}
                </td>
                <td className="text-end px-4 py-2.5 text-muted-foreground text-xs hidden md:table-cell">
                  {p.lastTraded}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function StrategyAssets() {
  const { t } = useI18n();
  const [days, setDays] = useState<DaysFilter>(90);
  const [sortKey, setSortKey] = useState<SortKey>("netPnl");

  const queryParam = days === 9999 ? "" : `?days=${days}`;
  const { data, isLoading } = useQuery<{ byPair: PairStats[]; totalTrades: number }>({
    queryKey: ["tba-trades-summary", days],
    queryFn: () => fetch(`/api/tba/trades/summary${queryParam}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const pairs = data?.byPair ?? [];

  const byMarket = useMemo(() => {
    const map = new Map<string, PairStats[]>();
    for (const p of pairs) {
      const market = p.market || "Spot";
      if (!map.has(market)) map.set(market, []);
      map.get(market)!.push(p);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [pairs]);

  const byExchange = useMemo(() => {
    const map = new Map<string, { netPnl: number; totalFees: number; tradeCount: number }>();
    for (const p of pairs) {
      const ex = p.exchange || "Unknown";
      const cur = map.get(ex) ?? { netPnl: 0, totalFees: 0, tradeCount: 0 };
      map.set(ex, {
        netPnl: cur.netPnl + p.netPnl,
        totalFees: cur.totalFees + p.totalFees,
        tradeCount: cur.tradeCount + p.tradeCount,
      });
    }
    return Array.from(map.entries()).sort((a, b) => b[1].netPnl - a[1].netPnl);
  }, [pairs]);

  const totalNetPnl = pairs.reduce((s, p) => s + p.netPnl, 0);
  const totalFees = pairs.reduce((s, p) => s + p.totalFees, 0);
  const totalGross = totalNetPnl + totalFees;
  const totalTrades = pairs.reduce((s, p) => s + p.tradeCount, 0);
  const totalWins = pairs.reduce((s, p) => s + p.winCount, 0);

  const DAYS_OPTIONS: { value: DaysFilter; label: string }[] = [
    { value: 30,   label: "30D" },
    { value: 90,   label: "90D" },
    { value: 365,  label: "1Y" },
    { value: 9999, label: "All" },
  ];

  const SORT_OPTIONS: { value: SortKey; label: string }[] = [
    { value: "netPnl",    label: "Net P&L" },
    { value: "tradeCount",label: "Trades" },
    { value: "winRate",   label: "Win %" },
    { value: "totalFees", label: "Fees" },
  ];

  return (
    <div className="pb-10 space-y-6">
      <div className="flex items-center gap-2">
        <Target className="h-5 w-5 text-primary" />
        <h1 className="text-lg font-bold text-foreground">{t("nav.strategyAssets")}</h1>
      </div>

      <div className="flex items-center gap-3 flex-wrap justify-between">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground me-1">Period:</span>
          {DAYS_OPTIONS.map(o => (
            <button
              key={o.value}
              onClick={() => setDays(o.value)}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-colors border",
                days === o.value
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
              )}
            >{o.label}</button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground me-1">Sort:</span>
          {SORT_OPTIONS.map(o => (
            <button
              key={o.value}
              onClick={() => setSortKey(o.value)}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-colors border",
                sortKey === o.value
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
              )}
            >{o.label}</button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : pairs.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-center">
          <Layers className="h-8 w-8 text-muted-foreground/30" />
          <div>
            <p className="font-semibold text-foreground">No trades found</p>
            <p className="text-sm text-muted-foreground mt-1">Import trades to see your asset and strategy breakdown.</p>
          </div>
          <Link href="/import">
            <span className="flex items-center gap-1 text-sm text-primary hover:underline font-medium">
              Import trades <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-card border border-border rounded-xl p-4 space-y-1">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Gross P&L</p>
              <p className={cn("text-2xl font-bold", totalGross >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                {fmt$(totalGross)}
              </p>
              <p className="text-xs text-muted-foreground">before expenses</p>
            </div>
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-4 space-y-1">
              <p className="text-[10px] uppercase tracking-wider text-amber-600 dark:text-amber-400 font-medium">Expenses</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">-{fmt$(totalFees)}</p>
              <p className="text-xs text-muted-foreground">fees + funding</p>
            </div>
            <div className="bg-card border border-border rounded-xl p-4 space-y-1">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Net P&L</p>
              <p className={cn("text-2xl font-bold", totalNetPnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                {fmt$(totalNetPnl)}
              </p>
              <p className="text-xs text-muted-foreground">after expenses</p>
            </div>
            <div className="bg-card border border-border rounded-xl p-4 space-y-1">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Win Rate</p>
              <p className={cn("text-2xl font-bold", totalTrades > 0 && totalWins / totalTrades >= 0.5 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                {totalTrades > 0 ? Math.round((totalWins / totalTrades) * 100) : 0}%
              </p>
              <p className="text-xs text-muted-foreground">{totalTrades} trades · {pairs.length} pairs</p>
            </div>
          </div>

          {byExchange.length > 1 && (
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border bg-muted/30">
                <Activity className="h-3.5 w-3.5 text-muted-foreground" />
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">By Exchange</p>
              </div>
              <div className="divide-y divide-border/40">
                {byExchange.map(([exchange, stats]) => {
                  const gross = stats.netPnl + stats.totalFees;
                  return (
                    <div key={exchange} className="flex items-center justify-between px-4 py-3 hover:bg-muted/10">
                      <div>
                        <p className="font-semibold text-sm text-foreground">{exchange}</p>
                        <p className="text-xs text-muted-foreground">{stats.tradeCount} trades</p>
                      </div>
                      <div className="text-end space-y-0.5">
                        <p className={cn("font-bold text-sm tabular-nums", pnlColor(stats.netPnl))}>
                          {fmt$(stats.netPnl)} net
                        </p>
                        <p className="text-xs text-amber-600 dark:text-amber-400 tabular-nums">
                          -{fmt$(stats.totalFees)} fees
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {byMarket.map(([market, marketPairs]) => (
            <div key={market} className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border bg-muted/30">
                {market === "Futures" ? (
                  <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{market}</p>
                <span className="ms-auto text-xs text-muted-foreground">{marketPairs.length} pair{marketPairs.length !== 1 ? "s" : ""}</span>
              </div>
              <PairTable pairs={marketPairs} sortKey={sortKey} />
            </div>
          ))}
        </>
      )}
    </div>
  );
}
