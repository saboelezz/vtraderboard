import { useState, useMemo } from "react";
import { Link } from "wouter";
import {
  format, subDays,
  startOfMonth, endOfMonth, subMonths,
  startOfYear, endOfYear, subYears,
  startOfWeek, endOfWeek, subWeeks,
  startOfQuarter, endOfQuarter, subQuarters, getQuarter,
} from "date-fns";
import {
  ChevronRight, BrainCircuit,
  TrendingUp, TrendingDown, Minus, ArrowUpRight,
  X, Columns, LineChart as LineChartIcon,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip,
  ResponsiveContainer, BarChart, Bar,
} from "recharts";
import { useQuery, useQueries } from "@tanstack/react-query";
import { useGetTbaBehaviorInsights } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import TimeRangePicker, { useTimeRange } from "@/components/TimeRangePicker";

// ── Types ────────────────────────────────────────────────────────────────────

type DashTab = "overview" | "chart" | "trends";
type TimelinePreset = "today" | "yesterday" | "7d" | "mtd" | "last_month" | "3m" | "ytd";

interface DayEntry {
  date: string;
  netPnl: number;
  fees?: number;
  tradeCount: number;
  winCount: number;
  lossCount: number;
  behaviorScore: number | null;
  topTags: string[];
}

interface PeriodSummary {
  netPnl: number;
  grossPnl: number;
  totalFees: number;
  winRate: number;
  tradeCount: number;
  tradingDays: number;
  avgBehaviorScore: number | null;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmt$(n: number): string {
  const abs = Math.abs(n);
  const s = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : abs.toFixed(0);
  return (n < 0 ? "-$" : "$") + s;
}
function pnlColor(pnl: number): string {
  return pnl > 0 ? "text-emerald-600 dark:text-emerald-400"
    : pnl < 0 ? "text-red-600 dark:text-red-400"
    : "text-muted-foreground";
}
function aggregateDays(days: DayEntry[], from: string, to: string): PeriodSummary {
  const filtered = days.filter(d => d.date >= from && d.date <= to && d.tradeCount > 0);
  const totalTrades = filtered.reduce((s, d) => s + d.tradeCount, 0);
  const winCount = filtered.reduce((s, d) => s + d.winCount, 0);
  const netPnl = filtered.reduce((s, d) => s + d.netPnl, 0);
  const totalFees = filtered.reduce((s, d) => s + (d.fees ?? 0), 0);
  const grossPnl = netPnl + totalFees;
  const scoredDays = filtered.filter(d => d.behaviorScore != null);
  const avgScore = scoredDays.length > 0
    ? Math.round(scoredDays.reduce((s, d) => s + d.behaviorScore!, 0) / scoredDays.length)
    : null;
  return {
    netPnl, grossPnl, totalFees,
    tradingDays: filtered.length, tradeCount: totalTrades,
    winRate: totalTrades > 0 ? (winCount / totalTrades) * 100 : 0,
    avgBehaviorScore: avgScore,
  };
}

function emptyPeriod(): PeriodSummary {
  return { netPnl: 0, grossPnl: 0, totalFees: 0, winRate: 0, tradeCount: 0, tradingDays: 0, avgBehaviorScore: null };
}

// ── KPI Tile ─────────────────────────────────────────────────────────────────

const PERIOD_CARD_COLORS = ["#1E3A8A", "#1D4ED8", "#2563EB", "#3B82F6"];

interface KpiTileProps {
  title: string;
  sublabel?: string;
  tileKey: string;
  color: string;
  current: PeriodSummary;
  previous: PeriodSummary | null;
  isLoading?: boolean;
  onClick?: () => void;
  active?: boolean;
}

function DeltaBadge({ current, previous, format: fmt }: { current: number; previous: number; format: (n: number) => string }) {
  if (previous === 0 && current === 0) return null;
  const delta = current - previous;
  const pct = previous !== 0 ? Math.round(Math.abs(delta / previous) * 100) : null;
  const up = delta > 0;
  const flat = delta === 0;
  if (flat) return <span className="flex items-center gap-0.5 text-muted-foreground text-[11px]"><Minus className="h-3 w-3" />—</span>;
  return (
    <span className={cn(
      "flex items-center gap-0.5 text-[11px] font-medium",
      up ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
    )}>
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {up ? "+" : ""}{fmt(delta)}{pct != null ? ` (${pct}%)` : ""}
    </span>
  );
}

function KpiTile({ title, sublabel, tileKey, color, current, previous, isLoading, onClick, active }: KpiTileProps) {
  if (isLoading) {
    return (
      <div className="rounded-lg overflow-hidden border border-border min-w-[200px] shrink-0">
        <div className="h-10 w-full" style={{ backgroundColor: color }} />
        <div className="bg-card p-4 space-y-2">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
    );
  }

  const hasTrades = current.tradeCount > 0;
  return (
    <div
      onClick={onClick}
      className="rounded-lg overflow-hidden shrink-0 min-w-[200px] cursor-pointer transition-all hover:shadow-lg border border-border"
      style={active ? { boxShadow: `0 0 0 2px ${color}, 0 4px 16px ${color}30` } : undefined}
    >
      <div className="px-4 py-2.5 flex items-center justify-between" style={{ backgroundColor: color }}>
        <div>
          <p className="text-[11px] uppercase tracking-wider font-bold text-white/95">{title}</p>
          {sublabel && <p className="text-[9px] text-white/60 mt-0.5">{sublabel}</p>}
        </div>
        {active && <span className="text-[9px] text-white/70 font-medium">● selected</span>}
      </div>

      <div className="bg-card p-4">
        {!hasTrades ? (
          <p className="text-sm text-muted-foreground italic">No trades</p>
        ) : (
          <>
            <p className={cn("text-2xl font-bold leading-none mb-1", pnlColor(current.netPnl))}>
              {fmt$(current.netPnl)}
            </p>
            <div className="flex items-center gap-2 mb-2.5">
              {previous && <DeltaBadge current={current.netPnl} previous={previous.netPnl} format={fmt$} />}
              {!previous && current.tradingDays > 0 && (
                <span className="text-[11px] text-muted-foreground">{current.tradingDays}d · {current.tradeCount}t</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
              <span className="text-muted-foreground">Gross P&L</span>
              <span className={cn("font-medium tabular-nums", pnlColor(current.grossPnl))}>{fmt$(current.grossPnl)}</span>
              <span className="text-muted-foreground">Expenses</span>
              <span className="font-medium tabular-nums text-amber-600 dark:text-amber-400">
                {current.totalFees > 0 ? `-${fmt$(current.totalFees)}` : "$0"}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}


// ── Dashboard tabs ────────────────────────────────────────────────────────────

const TABS: { key: DashTab; label: string; icon: React.ElementType }[] = [
  { key: "overview",  label: "Overview",  icon: LayoutDashboardIcon },
  { key: "chart",     label: "Chart",     icon: LineChartIcon },
  { key: "trends",    label: "Trends",    icon: TrendingUp },
];

function LayoutDashboardIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="7" height="9" x="3" y="3" rx="1" /><rect width="7" height="5" x="14" y="3" rx="1" /><rect width="7" height="9" x="14" y="12" rx="1" /><rect width="7" height="5" x="3" y="16" rx="1" />
    </svg>
  );
}

// ── Grouping types ────────────────────────────────────────────────────────────

type GroupMode = "market" | "pair" | "date";

const GROUP_MODES: { id: GroupMode; label: string }[] = [
  { id: "market", label: "Market" },
  { id: "pair",   label: "Pair" },
  { id: "date",   label: "Date" },
];

// ── Period comparison system ──────────────────────────────────────────────────

type PeriodMode = "weeks" | "months" | "quarters" | "years";

interface PeriodCard {
  key: string;
  label: string;
  sublabel: string;
  from: string;
  to: string;
  color: string;
}

const PERIOD_MODES: { id: PeriodMode; label: string }[] = [
  { id: "weeks",    label: "Weeks" },
  { id: "months",   label: "Months" },
  { id: "quarters", label: "Quarters" },
  { id: "years",    label: "Years" },
];

function buildPeriodCards(mode: PeriodMode, today: Date): PeriodCard[] {
  const fmtD = (d: Date) => format(d, "yyyy-MM-dd");
  const colors = PERIOD_CARD_COLORS;

  if (mode === "weeks") {
    return [0, 1, 2, 3].map(i => {
      const ref = subWeeks(today, i);
      const start = startOfWeek(ref, { weekStartsOn: 1 });
      const end = i === 0 ? today : endOfWeek(ref, { weekStartsOn: 1 });
      return {
        key: `week_${i}`,
        label: i === 0 ? "This Week" : i === 1 ? "Last Week" : `${i}W Ago`,
        sublabel: format(start, "MMM d") + (i === 0 ? " – now" : " – " + format(end, "MMM d")),
        from: fmtD(start), to: fmtD(end), color: colors[i],
      };
    });
  }
  if (mode === "months") {
    return [0, 1, 2, 3].map(i => {
      const ref = subMonths(today, i);
      const start = startOfMonth(ref);
      const end = i === 0 ? today : endOfMonth(ref);
      return {
        key: `month_${i}`,
        label: i === 0 ? "This Month" : i === 1 ? "Last Month" : format(ref, "MMM yyyy"),
        sublabel: format(start, "MMM d") + (i === 0 ? " – now" : " – " + format(end, "MMM d")),
        from: fmtD(start), to: fmtD(end), color: colors[i],
      };
    });
  }
  if (mode === "quarters") {
    return [0, 1, 2, 3].map(i => {
      const ref = subQuarters(today, i);
      const start = startOfQuarter(ref);
      const end = i === 0 ? today : endOfQuarter(ref);
      const q = getQuarter(ref);
      return {
        key: `quarter_${i}`,
        label: i === 0 ? "This Quarter" : i === 1 ? "Last Quarter" : `Q${q} ${format(ref, "yyyy")}`,
        sublabel: format(start, "MMM d") + (i === 0 ? " – now" : " – " + format(end, "MMM d")),
        from: fmtD(start), to: fmtD(end), color: colors[i],
      };
    });
  }
  return [0, 1, 2, 3].map(i => {
    const ref = subYears(today, i);
    const start = startOfYear(ref);
    const end = i === 0 ? today : endOfYear(ref);
    return {
      key: `year_${i}`,
      label: i === 0 ? "This Year" : format(ref, "yyyy"),
      sublabel: i === 0 ? format(start, "MMM d") + " – now" : format(ref, "yyyy"),
      from: fmtD(start), to: fmtD(end), color: colors[i],
    };
  });
}

type PairRow = {
  symbol: string; market: string; exchange: string;
  tradeCount: number; winCount: number; netPnl: number;
  grossPnl: number; totalFees: number; lastTraded: string;
};

type ColKey = "trades" | "winPct" | "grossPnl" | "fees" | "netPnl";

const COL_DEFS: { key: ColKey; label: string; on: boolean }[] = [
  { key: "trades",   label: "Trades",    on: true },
  { key: "winPct",   label: "Win %",     on: true },
  { key: "grossPnl", label: "Gross P&L", on: false },
  { key: "fees",     label: "Fees",      on: true },
  { key: "netPnl",   label: "Net PnL",   on: true },
];

interface GroupedBucket {
  key: string;
  label: string;
  pairs: PairRow[];
}

function groupByMode(pairs: PairRow[], mode: GroupMode): GroupedBucket[] {
  const map = new Map<string, PairRow[]>();
  for (const p of pairs) {
    let key: string;
    if (mode === "market") key = p.market || "Spot";
    else if (mode === "pair") key = p.symbol;
    else key = p.lastTraded || "Unknown";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(p);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, items]) => ({
      key,
      label: mode === "market" ? key
        : mode === "pair" ? key
        : key,
      pairs: items,
    }));
}

function TradesByPairPanel({ label, dateRange, onClose }: {
  label: string;
  dateRange: { from: string; to: string };
  onClose: () => void;
}) {
  const [groupMode, setGroupMode] = useState<GroupMode>("market");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [visibleCols, setVisibleCols] = useState<Set<ColKey>>(
    () => new Set(COL_DEFS.filter(c => c.on).map(c => c.key))
  );
  const [showColChooser, setShowColChooser] = useState(false);

  const { data, isLoading } = useQuery<{ byPair: PairRow[] }>({
    queryKey: ["trades-by-pair", dateRange.from, dateRange.to],
    queryFn: () => fetch(`/api/tba/trades/summary?from=${dateRange.from}&to=${dateRange.to}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const byPair = data?.byPair ?? [];
  const grouped = useMemo(() => groupByMode(byPair, groupMode), [byPair, groupMode]);

  const handleGroupModeChange = (mode: GroupMode) => {
    setGroupMode(mode);
    setExpandedGroups(new Set());
  };

  const toggleGroup = (key: string) =>
    setExpandedGroups(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const toggleCol = (col: ColKey) =>
    setVisibleCols(prev => {
      const next = new Set(prev);
      next.has(col) ? next.delete(col) : next.add(col);
      return next;
    });

  const groupLabel = groupMode === "market" ? "Market" : groupMode === "pair" ? "Pair" : "Date";

  return (
    <div className="mt-4 border border-border rounded-xl overflow-hidden bg-card">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/30 flex-wrap gap-2">
        <p className="text-xs font-semibold text-foreground">
          Trades by {groupLabel} — <span className="text-primary">{label}</span>
        </p>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-md border border-border overflow-hidden text-[10px]">
            {GROUP_MODES.map(mode => (
              <button
                key={mode.id}
                onClick={() => handleGroupModeChange(mode.id)}
                className={cn(
                  "px-2.5 py-1 font-medium transition-colors",
                  groupMode === mode.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
                )}
              >
                {mode.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <button
              onClick={() => setShowColChooser(v => !v)}
              className="h-6 px-2 flex items-center gap-1 rounded text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors border border-border/50"
            >
              <Columns className="h-3 w-3" />
              Columns
            </button>
            {showColChooser && (
              <div className="absolute end-0 top-8 z-50 bg-card border border-border rounded-lg shadow-xl p-2 min-w-[140px] space-y-0.5">
                {COL_DEFS.map(col => (
                  <label key={col.key} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted/50 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={visibleCols.has(col.key)}
                      onChange={() => toggleCol(col.key)}
                      className="rounded accent-primary"
                    />
                    {col.label}
                  </label>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {isLoading ? (
        <div className="p-4 space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-8 w-full" />)}</div>
      ) : byPair.length === 0 ? (
        <p className="text-sm text-muted-foreground italic p-4">No trades in this period.</p>
      ) : (
        <div className="divide-y divide-border/50">
          {grouped.map(({ key, label: groupLbl, pairs }) => {
            const isExpanded = expandedGroups.has(key);
            const totTrades = pairs.reduce((s, p) => s + p.tradeCount, 0);
            const totWins   = pairs.reduce((s, p) => s + p.winCount,   0);
            const totGross  = pairs.reduce((s, p) => s + (p.grossPnl ?? 0), 0);
            const totFees   = pairs.reduce((s, p) => s + p.totalFees,  0);
            const totNet    = pairs.reduce((s, p) => s + p.netPnl,     0);
            const totWinPct = totTrades > 0 ? Math.round((totWins / totTrades) * 100) : 0;

            return (
              <div key={key}>
                <div
                  className="px-4 py-2 bg-muted/20 flex items-center justify-between cursor-pointer select-none hover:bg-muted/30 transition-colors"
                  onClick={() => toggleGroup(key)}
                >
                  <div className="flex items-center gap-2">
                    <ChevronRight className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-150", isExpanded && "rotate-90")} />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{groupLbl}</span>
                    <span className="text-[10px] text-muted-foreground/60">{totTrades} trade{totTrades !== 1 ? "s" : ""}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className={cn("font-semibold", totWinPct >= 50 ? "text-emerald-500" : "text-red-500")}>{totWinPct}% win</span>
                    <span className="text-muted-foreground">-{fmt$(totFees)} fees</span>
                    <span className={cn("font-bold", totNet >= 0 ? "text-emerald-500" : "text-red-500")}>
                      {totNet >= 0 ? "+" : ""}{fmt$(totNet)} net
                    </span>
                  </div>
                </div>
                {isExpanded && (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/40 bg-muted/10">
                        <th className="text-start px-4 py-2 font-medium text-muted-foreground">Pair</th>
                        {visibleCols.has("trades")   && <th className="text-end px-3 py-2 font-medium text-muted-foreground">Trades</th>}
                        {visibleCols.has("winPct")   && <th className="text-end px-3 py-2 font-medium text-muted-foreground">Win %</th>}
                        {visibleCols.has("grossPnl") && <th className="text-end px-3 py-2 font-medium text-muted-foreground">Gross P&L</th>}
                        {visibleCols.has("fees")     && <th className="text-end px-3 py-2 font-medium text-muted-foreground hidden sm:table-cell">Fees</th>}
                        {visibleCols.has("netPnl")   && <th className="text-end px-4 py-2 font-medium text-muted-foreground">Net PnL</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {pairs.map((p, i) => {
                        const wr = p.tradeCount > 0 ? Math.round((p.winCount / p.tradeCount) * 100) : 0;
                        return (
                          <tr key={i} className="border-b border-border/30 last:border-0 hover:bg-muted/20 transition-colors">
                            <td className="px-4 py-2.5 font-medium text-foreground">
                              {p.symbol}
                              {p.exchange && <span className="ms-1.5 text-[10px] text-muted-foreground font-normal">{p.exchange}</span>}
                            </td>
                            {visibleCols.has("trades") && <td className="text-end px-3 py-2.5">{p.tradeCount}</td>}
                            {visibleCols.has("winPct") && (
                              <td className={cn("text-end px-3 py-2.5 font-medium", wr >= 50 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                                {p.tradeCount > 0 ? `${wr}%` : "—"}
                              </td>
                            )}
                            {visibleCols.has("grossPnl") && (
                              <td className={cn("text-end px-3 py-2.5 font-medium",
                                (p.grossPnl ?? 0) > 0 ? "text-emerald-600 dark:text-emerald-400" :
                                (p.grossPnl ?? 0) < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                                {(p.grossPnl ?? 0) >= 0 ? "+" : ""}{fmt$(p.grossPnl ?? 0)}
                              </td>
                            )}
                            {visibleCols.has("fees") && <td className="text-end px-3 py-2.5 text-muted-foreground hidden sm:table-cell">-{fmt$(p.totalFees)}</td>}
                            {visibleCols.has("netPnl") && (
                              <td className={cn("text-end px-4 py-2.5 font-bold",
                                p.netPnl > 0 ? "text-emerald-600 dark:text-emerald-400" :
                                p.netPnl < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                                {p.netPnl >= 0 ? "+" : ""}{fmt$(p.netPnl)}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border/40 bg-muted/10">
                        <td className="px-4 py-2 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Total</td>
                        {visibleCols.has("trades")   && <td className="text-end px-3 py-2 text-xs font-medium">{totTrades}</td>}
                        {visibleCols.has("winPct")   && <td className={cn("text-end px-3 py-2 text-xs font-medium", totWinPct >= 50 ? "text-emerald-500" : "text-red-500")}>{totWinPct}%</td>}
                        {visibleCols.has("grossPnl") && <td className={cn("text-end px-3 py-2 text-xs font-medium", totGross >= 0 ? "text-emerald-500" : "text-red-500")}>{totGross >= 0 ? "+" : ""}{fmt$(totGross)}</td>}
                        {visibleCols.has("fees")     && <td className="text-end px-3 py-2 text-xs text-muted-foreground hidden sm:table-cell">-{fmt$(totFees)}</td>}
                        {visibleCols.has("netPnl")   && <td className={cn("text-end px-4 py-2 text-xs font-bold", totNet >= 0 ? "text-emerald-500" : "text-red-500")}>{totNet >= 0 ? "+" : ""}{fmt$(totNet)}</td>}
                      </tr>
                    </tfoot>
                  </table>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Capital Efficiency Card ──────────────────────────────────────────────────

interface CapEffData {
  totalTrades: number;
  leveragedTradeCount: number;
  totalMarginUsed: number;
  totalPositionValue: number;
  avgLeverage: number;
  returnOnMargin: number;
  capitalEfficiency: number;
  netPnl: number;
  byType: { spot: number; futures: number; margin: number };
  byLeverage: { bucket: string; trades: number; netPnl: number; marginUsed: number }[];
  byPositionSize?: { bucket: string; trades: number; netPnl: number; totalPosValue: number; efficiency: number }[];
}

function CapitalEfficiencyCard() {
  const { data, isLoading } = useQuery<CapEffData>({
    queryKey: ["capital-efficiency", "month"],
    queryFn: async () => {
      const r = await fetch("/api/tba/capital-efficiency?period=month");
      if (!r.ok) throw new Error(`Capital efficiency fetch failed: ${r.status}`);
      return r.json();
    },
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <Skeleton className="h-5 w-48" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-16 rounded-lg" />)}
        </div>
      </div>
    );
  }

  if (!data || data.totalTrades === 0) return null;

  const metrics = [
    {
      label: "Margin Used",
      value: fmt$(data.totalMarginUsed),
      sub: `${data.totalTrades} trades`,
      color: "text-blue-400",
    },
    {
      label: "Avg Leverage",
      value: `${data.avgLeverage}x`,
      sub: `${data.leveragedTradeCount} leveraged`,
      color: data.avgLeverage <= 3 ? "text-emerald-400" : data.avgLeverage <= 10 ? "text-amber-400" : "text-red-400",
    },
    {
      label: "Return on Margin",
      value: `${data.returnOnMargin >= 0 ? "+" : ""}${data.returnOnMargin}%`,
      sub: `Net ${fmt$(data.netPnl)}`,
      color: data.returnOnMargin >= 0 ? "text-emerald-400" : "text-red-400",
    },
    {
      label: "Capital Efficiency",
      value: `${data.capitalEfficiency >= 0 ? "+" : ""}${data.capitalEfficiency}%`,
      sub: `${fmt$(data.totalPositionValue)} volume`,
      color: data.capitalEfficiency >= 0 ? "text-emerald-400" : "text-red-400",
    },
  ];

  return (
    <div className="bg-card border border-border rounded-xl p-5 space-y-3">
      <div className="flex items-center gap-2">
        <svg className="h-4 w-4 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
        </svg>
        <h2 className="text-sm font-semibold text-foreground">Capital Efficiency — This Month</h2>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {metrics.map(m => (
          <div key={m.label} className="bg-muted/30 rounded-lg p-3 space-y-1">
            <p className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground">{m.label}</p>
            <p className={cn("text-lg font-bold", m.color)}>{m.value}</p>
            <p className="text-[10px] text-muted-foreground">{m.sub}</p>
          </div>
        ))}
      </div>
      {data.byLeverage.length > 1 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-1">
          {data.byLeverage.map(b => (
            <div key={b.bucket} className="text-center bg-muted/20 rounded-md py-2 px-2 space-y-0.5">
              <p className="text-xs font-semibold">{b.bucket}</p>
              <p className={cn("text-sm font-bold", b.netPnl >= 0 ? "text-emerald-400" : "text-red-400")}>{fmt$(b.netPnl)}</p>
              <p className="text-[9px] text-muted-foreground">{b.trades} trades</p>
            </div>
          ))}
        </div>
      )}
      {(data.byType.spot !== 0 || data.byType.futures !== 0 || data.byType.margin !== 0) && (
        <div className="flex items-center gap-4 pt-1 text-xs">
          <span className="text-muted-foreground">P&L by type:</span>
          {data.byType.spot !== 0 && <span className={pnlColor(data.byType.spot)}>Spot {fmt$(data.byType.spot)}</span>}
          {data.byType.futures !== 0 && <span className={pnlColor(data.byType.futures)}>Futures {fmt$(data.byType.futures)}</span>}
          {data.byType.margin !== 0 && <span className={pnlColor(data.byType.margin)}>Margin {fmt$(data.byType.margin)}</span>}
        </div>
      )}
      {data.byPositionSize && data.byPositionSize.length > 1 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground">Efficiency by Position Size</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {data.byPositionSize.map(s => (
              <div key={s.bucket} className="text-center bg-muted/20 rounded-md py-2 px-2 space-y-0.5">
                <p className="text-xs font-semibold">{s.bucket}</p>
                <p className={cn("text-sm font-bold", s.efficiency >= 0 ? "text-emerald-400" : "text-red-400")}>{s.efficiency >= 0 ? "+" : ""}{s.efficiency}%</p>
                <p className="text-[9px] text-muted-foreground">{s.trades} trades · {fmt$(s.netPnl)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Chart Tab — Equity Curve ─────────────────────────────────────────────────

function ChartTab({ allDays }: { allDays: DayEntry[] }) {
  const chartData = useMemo(() => {
    const sorted = [...allDays].filter(d => d.tradeCount > 0).sort((a, b) => a.date.localeCompare(b.date));
    let cumulative = 0;
    return sorted.map(d => {
      cumulative += d.netPnl;
      return { date: d.date, label: format(new Date(d.date + "T12:00:00"), "MMM d"), netPnl: d.netPnl, cumulative: Math.round(cumulative * 100) / 100 };
    });
  }, [allDays]);

  if (chartData.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-center min-h-[300px]">
        <LineChartIcon className="h-8 w-8 text-muted-foreground/30" />
        <p className="font-semibold text-foreground">No trade data yet</p>
        <p className="text-sm text-muted-foreground">Import trades to see your equity curve here.</p>
        <Link href="/import">
          <span className="flex items-center gap-1 text-sm text-primary hover:underline font-medium">Import trades <ArrowUpRight className="h-3.5 w-3.5" /></span>
        </Link>
      </div>
    );
  }

  const finalPnl = chartData[chartData.length - 1]?.cumulative ?? 0;

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Equity Curve</h3>
            <p className="text-xs text-muted-foreground">Cumulative P&L over time</p>
          </div>
          <div className={cn("text-lg font-bold", pnlColor(finalPnl))}>
            {finalPnl >= 0 ? "+" : ""}{fmt$(finalPnl)}
          </div>
        </div>
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickFormatter={(v: number) => fmt$(v)} width={60} />
            <ReTooltip
              contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
              formatter={(value: number) => [fmt$(value), "Cumulative P&L"]}
              labelFormatter={(l: string) => l}
            />
            <Line type="monotone" dataKey="cumulative" stroke="#3b82f6" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-card border border-border rounded-xl p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-foreground">Daily P&L</h3>
          <p className="text-xs text-muted-foreground">Net profit/loss per trading day</p>
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickFormatter={(v: number) => fmt$(v)} width={60} />
            <ReTooltip
              contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
              formatter={(value: number) => [fmt$(value), "Net P&L"]}
            />
            <Bar dataKey="netPnl" fill="#3b82f6" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ── Trends Tab ───────────────────────────────────────────────────────────────

type TrendPeriod = "daily" | "weekly" | "monthly";

function TrendsTab({ allDays }: { allDays: DayEntry[] }) {
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>("daily");

  const trendData = useMemo(() => {
    const sorted = [...allDays].filter(d => d.tradeCount > 0).sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length === 0) return [];

    if (trendPeriod === "daily") {
      return sorted.map(d => ({
        period: format(new Date(d.date + "T12:00:00"), "MMM d"),
        netPnl: d.netPnl,
        trades: d.tradeCount,
        winRate: d.tradeCount > 0 ? Math.round((d.winCount / d.tradeCount) * 100) : 0,
      }));
    }

    const buckets = new Map<string, { netPnl: number; trades: number; wins: number }>();
    for (const d of sorted) {
      const dt = new Date(d.date + "T12:00:00");
      const key = trendPeriod === "weekly"
        ? format(startOfWeek(dt, { weekStartsOn: 1 }), "yyyy-MM-dd")
        : format(dt, "yyyy-MM");
      if (!buckets.has(key)) buckets.set(key, { netPnl: 0, trades: 0, wins: 0 });
      const b = buckets.get(key)!;
      b.netPnl += d.netPnl;
      b.trades += d.tradeCount;
      b.wins += d.winCount;
    }
    return Array.from(buckets.entries()).map(([key, b]) => ({
      period: trendPeriod === "weekly"
        ? format(new Date(key + "T12:00:00"), "MMM d")
        : format(new Date(key + "-01T12:00:00"), "MMM yyyy"),
      netPnl: Math.round(b.netPnl * 100) / 100,
      trades: b.trades,
      winRate: b.trades > 0 ? Math.round((b.wins / b.trades) * 100) : 0,
    }));
  }, [allDays, trendPeriod]);

  if (trendData.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-center min-h-[300px]">
        <TrendingUp className="h-8 w-8 text-muted-foreground/30" />
        <p className="font-semibold text-foreground">No trend data yet</p>
        <p className="text-sm text-muted-foreground">You need at least a few days of trade data to see trends.</p>
        <Link href="/import">
          <span className="flex items-center gap-1 text-sm text-primary hover:underline font-medium">Import trades <ArrowUpRight className="h-3.5 w-3.5" /></span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground">Period:</span>
        {(["daily", "weekly", "monthly"] as TrendPeriod[]).map(p => (
          <button
            key={p}
            onClick={() => setTrendPeriod(p)}
            className={cn(
              "px-2.5 py-1 rounded-md text-xs font-medium transition-colors border",
              trendPeriod === p
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
            )}
          >
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </button>
        ))}
      </div>

      <div className="bg-card border border-border rounded-xl p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-foreground">P&L Trend</h3>
          <p className="text-xs text-muted-foreground">Net profit/loss per {trendPeriod === "daily" ? "day" : trendPeriod === "weekly" ? "week" : "month"}</p>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={trendData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
            <XAxis dataKey="period" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickFormatter={(v: number) => fmt$(v)} width={60} />
            <ReTooltip
              contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
              formatter={(value: number, name: string) => [name === "netPnl" ? fmt$(value) : value, name === "netPnl" ? "Net P&L" : name]}
            />
            <Bar dataKey="netPnl" fill="#3b82f6" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-foreground">Win Rate Trend</h3>
            <p className="text-xs text-muted-foreground">Percentage of winning trades</p>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
              <XAxis dataKey="period" tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} width={40} />
              <ReTooltip
                contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                formatter={(value: number) => [`${value}%`, "Win Rate"]}
              />
              <Line type="monotone" dataKey="winRate" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-foreground">Trade Volume</h3>
            <p className="text-xs text-muted-foreground">Number of trades per period</p>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
              <XAxis dataKey="period" tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} width={40} />
              <ReTooltip
                contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                formatter={(value: number) => [value, "Trades"]}
              />
              <Bar dataKey="trades" fill="#8b5cf6" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<DashTab>("overview");
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [periodMode, setPeriodMode] = useState<PeriodMode>(
    () => (localStorage.getItem("tb_period_mode") as PeriodMode) ?? "months"
  );
  const [timeRange, setTimeRange] = useTimeRange("1y");
  const { t } = useI18n();

  const { data: insightsData, isLoading: isLoadingInsights } = useGetTbaBehaviorInsights({ period: "month" });

  const fromYear = new Date(timeRange.from + "T12:00:00").getFullYear();
  const toYear = new Date(timeRange.to + "T12:00:00").getFullYear();
  const yearsToFetch = useMemo(() => {
    const years: number[] = [];
    for (let y = fromYear; y <= toYear; y++) years.push(y);
    return years;
  }, [fromYear, toYear]);

  const yearQueries = useQueries({
    queries: yearsToFetch.map(y => ({
      queryKey: ["tba-calendar-year", y],
      queryFn: () => fetch(`/api/tba/calendar-year?year=${y}`).then(r => r.json()) as Promise<{ days: DayEntry[] }>,
      staleTime: 60_000,
    })),
  });

  const isLoadingYear = yearQueries.some(q => q.isLoading);

  const allDays = useMemo(() => {
    const raw: DayEntry[] = [];
    for (const q of yearQueries) {
      if (q.data?.days) raw.push(...q.data.days);
    }
    return raw.filter(d => d.date >= timeRange.from && d.date <= timeRange.to);
  }, [yearQueries, timeRange.from, timeRange.to]);

  // ── KPI period cards
  const today = new Date();

  const periodCards = useMemo(
    () => buildPeriodCards(periodMode, today),
    [periodMode]
  );

  const kpiData = useMemo(
    () => periodCards.map(card => ({
      ...card,
      summary: aggregateDays(allDays, card.from, card.to),
    })),
    [allDays, periodCards]
  );

  const allInsights = insightsData?.insights ?? [];
  const coachInsights = [
    ...allInsights.filter(i => i.severity === "critical" || i.severity === "warning"),
    ...allInsights.filter(i => i.severity === "positive"),
  ].slice(0, 5);

  return (
    <div className="space-y-0 pb-10">

      {/* ── TIME RANGE + TAB BAR ──────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold tracking-tight">{t("nav.dashboard")}</h1>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["30d", "3m", "6m", "1y", "ytd", "all"]}
          compact
        />
      </div>
      <div className="flex items-center gap-1 border-b border-border mb-5 -mx-4 md:-mx-8 px-4 md:px-8 overflow-x-auto no-scrollbar">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={cn(
              "flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-all shrink-0",
              activeTab === key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {t(`dashboard.tabs.${key}`) || label}
          </button>
        ))}
      </div>

      {/* ── TAB CONTENT ───────────────────────────────────────────────── */}

      {activeTab === "overview" && (
        <div className="space-y-5">
          {/* ── Period Comparison KPI tiles (overview only) */}
          <div>
            <div className="flex items-center gap-1.5 mb-3 flex-wrap">
              <span className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground shrink-0 me-1">Compare:</span>
              {PERIOD_MODES.map(mode => (
                <button
                  key={mode.id}
                  onClick={() => {
                    setPeriodMode(mode.id);
                    localStorage.setItem("tb_period_mode", mode.id);
                    setSelectedCard(null);
                  }}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-medium transition-colors border",
                    periodMode === mode.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
                  )}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
              {kpiData.map(card => (
                <KpiTile
                  key={card.key}
                  title={card.label}
                  sublabel={card.sublabel}
                  tileKey={card.key}
                  color={card.color}
                  current={card.summary}
                  previous={null}
                  isLoading={isLoadingYear}
                  onClick={() => setSelectedCard(selectedCard === card.key ? null : card.key)}
                  active={selectedCard === card.key}
                />
              ))}
            </div>
            {selectedCard && (() => {
              const card = kpiData.find(c => c.key === selectedCard);
              return card ? (
                <TradesByPairPanel
                  label={card.label}
                  dateRange={{ from: card.from, to: card.to }}
                  onClose={() => setSelectedCard(null)}
                />
              ) : null;
            })()}
          </div>

          {/* ── Capital Efficiency Card */}
          <CapitalEfficiencyCard />

          {/* ── AI Coach */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <BrainCircuit className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">AI Coach — This Month</h2>
            </div>
            {isLoadingInsights ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[1,2,3,4].map(i => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
              </div>
            ) : coachInsights.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {coachInsights.map(insight => (
                  <div key={insight.id} className={cn("p-3 rounded-xl border space-y-1", insight.severity === "critical" ? "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800" : insight.severity === "warning" ? "bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800" : "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800")}>
                    <p className={cn("font-semibold text-[10px] uppercase tracking-wide", insight.severity === "critical" ? "text-red-700 dark:text-red-400" : insight.severity === "warning" ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400")}>{insight.title}</p>
                    <p className="text-muted-foreground leading-relaxed text-xs">{insight.description}</p>
                    {insight.dataPoint && <p className="text-[10px] font-mono text-foreground/60">{insight.dataPoint}</p>}
                    {insight.action && <p className="text-[10px] text-foreground/70 pt-1 border-t border-border/40">→ {insight.action}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground leading-relaxed">Tag your trades to unlock behavioral coaching insights.</p>
            )}
          </div>
        </div>
      )}

      {activeTab === "chart" && <ChartTab allDays={allDays} />}

      {activeTab === "trends" && <TrendsTab allDays={allDays} />}

    </div>
  );
}
