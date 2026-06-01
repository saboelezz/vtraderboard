import { useState, useMemo, useEffect } from "react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, subMonths, addMonths, isToday } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Link } from "wouter";
import TimeRangePicker, { useTimeRange } from "@/components/TimeRangePicker";

// ── Types ────────────────────────────────────────────────────────────────────

interface DayEntry {
  date: string;
  netPnl: number;
  tradeCount: number;
  winCount: number;
  lossCount: number;
  behaviorScore: number | null;
  topTags: string[];
}

type HeatSection = "yearly" | "monthly" | "weekly" | "behavior" | "risk";
type YearMetric = "pnl" | "score" | "count" | "winrate";

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmt$(n: number): string {
  const abs = Math.abs(n);
  const s = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : abs.toFixed(0);
  return (n < 0 ? "-$" : "$") + s;
}
function isLeapYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function cellColorForMetric(d: DayEntry | undefined, metric: YearMetric): string {
  if (!d || d.tradeCount === 0) return "bg-slate-100 dark:bg-slate-800";
  switch (metric) {
    case "pnl":
      if (d.netPnl > 0) {
        const intensity = Math.min(d.netPnl / 500, 1);
        return intensity > 0.5 ? "bg-emerald-500" : "bg-emerald-300";
      }
      if (d.netPnl < 0) {
        const intensity = Math.min(Math.abs(d.netPnl) / 500, 1);
        return intensity > 0.5 ? "bg-red-500" : "bg-red-300";
      }
      return "bg-slate-200";
    case "score": {
      const s = d.behaviorScore;
      if (s == null) return "bg-slate-200 dark:bg-slate-700";
      if (s >= 75) return "bg-emerald-400";
      if (s >= 55) return "bg-amber-400";
      return "bg-red-400";
    }
    case "count": {
      const c = d.tradeCount;
      if (c >= 10) return "bg-blue-500";
      if (c >= 5) return "bg-blue-300";
      return "bg-blue-200";
    }
    case "winrate": {
      const wr = d.winCount / d.tradeCount;
      if (wr >= 0.6) return "bg-emerald-400";
      if (wr >= 0.4) return "bg-amber-400";
      return "bg-red-400";
    }
  }
}

function tooltipValue(d: DayEntry, metric: YearMetric): string {
  switch (metric) {
    case "pnl": return fmt$(d.netPnl);
    case "score": return d.behaviorScore != null ? `Score ${d.behaviorScore}` : "No score";
    case "count": return `${d.tradeCount} trades`;
    case "winrate": return `${Math.round((d.winCount / d.tradeCount) * 100)}% win`;
  }
}

// ── Year Heatmap Section ─────────────────────────────────────────────────────

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DAY_LABELS  = ["","M","","W","","F",""];

const YEAR_METRIC_LABELS: { key: YearMetric; label: string }[] = [
  { key: "pnl",     label: "Net P&L"     },
  { key: "score",   label: "Behavior"    },
  { key: "count",   label: "Trade Count" },
  { key: "winrate", label: "Win Rate"    },
];

function YearHeatmap({ year, metric, onDrillDay, rangeFrom, rangeTo }: { year: number; metric: YearMetric; onDrillDay: (date: string) => void; rangeFrom?: string; rangeTo?: string }) {
  const [tooltip, setTooltip] = useState<{ day: DayEntry; x: number; y: number } | null>(null);

  const { data, isLoading } = useQuery<{ year: string; days: DayEntry[]; yearSummary: { totalNetPnl: number; totalTrades: number; winRate: number; tradingDays: number } }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });

  if (isLoading) return <div className="space-y-3"><Skeleton className="h-5 w-48" /><Skeleton className="h-28 w-full" /></div>;

  const filteredDays = (data?.days ?? []).filter(d => {
    if (rangeFrom && d.date < rangeFrom) return false;
    if (rangeTo && d.date > rangeTo) return false;
    return true;
  });
  const dayMap: Map<string, DayEntry> = new Map(filteredDays.map(d => [d.date, d] as [string, DayEntry]));
  const jan1 = new Date(year, 0, 1);
  const startOffset = jan1.getDay();
  const cells: (string | null)[] = Array(startOffset).fill(null);
  const dec31 = new Date(year, 11, 31);
  let cur = new Date(jan1);
  while (cur <= dec31) { cells.push(format(cur, "yyyy-MM-dd")); cur = new Date(cur.getTime() + 86400000); }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const monthCols: { label: string; col: number }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const first = week.find(d => d !== null);
    if (!first) return;
    const m = new Date(first).getMonth();
    if (m !== lastMonth) { monthCols.push({ label: MONTH_NAMES[m], col: wi }); lastMonth = m; }
  });
  const summary = data?.yearSummary;

  return (
    <div className="space-y-3">
      {summary && summary.tradingDays > 0 && (
        <div className="flex items-center gap-5 flex-wrap text-sm">
          <span className={cn("font-bold", summary.totalNetPnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
            {summary.totalNetPnl >= 0 ? "+" : ""}{fmt$(summary.totalNetPnl)}
          </span>
          <span className="text-muted-foreground">{summary.tradingDays} trading days</span>
          <span className="text-muted-foreground">{summary.totalTrades} trades</span>
          <span className="text-muted-foreground">{Math.round(summary.winRate * 100)}% win rate</span>
        </div>
      )}
      <div className="overflow-x-auto">
        <div className="inline-block">
          <div className="flex mb-1" style={{ paddingLeft: 20 }}>
            {weeks.map((_, wi) => {
              const lbl = monthCols.find(m => m.col === wi);
              return <div key={wi} className="text-[9px] text-muted-foreground uppercase shrink-0" style={{ width: 15, marginRight: 2 }}>{lbl?.label ?? ""}</div>;
            })}
          </div>
          <div className="flex gap-0.5">
            <div className="flex flex-col gap-0.5 mr-1 shrink-0">
              {DAY_LABELS.map((d, i) => <div key={i} className="text-[9px] text-muted-foreground/50 flex items-center justify-end pr-0.5" style={{ width: 14, height: 15 }}>{d}</div>)}
            </div>
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-0.5 shrink-0">
                {week.map((dateStr, di) => {
                  if (!dateStr) return <div key={di} style={{ width: 13, height: 13 }} />;
                  const d = dayMap.get(dateStr);
                  const cls = cellColorForMetric(d, metric);
                  return (
                    <button key={di}
                      className={cn("rounded-sm transition-all hover:scale-125 hover:z-10", cls)}
                      style={{ width: 13, height: 13 }}
                      onClick={() => onDrillDay(dateStr)}
                      onMouseEnter={e => d && d.tradeCount > 0 && setTooltip({ day: d, x: e.clientX, y: e.clientY })}
                      onMouseLeave={() => setTooltip(null)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 mt-3 text-[10px] text-muted-foreground flex-wrap" style={{ paddingLeft: 20 }}>
            {metric === "pnl" && (<><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400 inline-block" />Profit</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400 inline-block" />Loss</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800 inline-block border" />No trades</span></>)}
            {metric === "score" && (<><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400 inline-block" />75+</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" />55–74</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400 inline-block" />{"<55"}</span></>)}
            {metric === "count" && (<><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-blue-500 inline-block" />10+ trades</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-blue-300 inline-block" />5–9</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-blue-200 inline-block" />1–4</span></>)}
            {metric === "winrate" && (<><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400 inline-block" />60%+</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" />40–60%</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400 inline-block" />{"<40%"}</span></>)}
            <span className="text-muted-foreground/60 ml-2">Click any cell → day view</span>
          </div>
        </div>
      </div>
      {tooltip && (
        <div className="fixed z-50 pointer-events-none bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5" style={{ left: tooltip.x + 14, top: tooltip.y - 72 }}>
          <div className="font-semibold text-foreground">{tooltip.day.date}</div>
          <div className="text-muted-foreground">{tooltip.day.tradeCount} trades</div>
          <div className="font-medium">{tooltipValue(tooltip.day, metric)}</div>
        </div>
      )}
    </div>
  );
}

// ── Monthly Heatmap ───────────────────────────────────────────────────────────

function MonthHeatmap({ month, metric, rangeFrom, rangeTo }: { month: Date; metric: YearMetric; rangeFrom?: string; rangeTo?: string }) {
  const monthStr = format(month, "yyyy-MM");
  const { data, isLoading } = useQuery<{ days: DayEntry[]; monthSummary: { totalNetPnl: number; totalTrades: number; winRate: number; tradingDays: number } }>({
    queryKey: ["tba-calendar-month-heatmap", monthStr],
    queryFn: () => fetch(`/api/tba/calendar?month=${monthStr}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const monthStart = startOfMonth(month);
  const monthEnd = endOfMonth(month);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPad = monthStart.getDay();
  const filteredMonthDays = (data?.days ?? []).filter(d => {
    if (rangeFrom && d.date < rangeFrom) return false;
    if (rangeTo && d.date > rangeTo) return false;
    return true;
  });
  const dayMap: Map<string, DayEntry> = new Map(filteredMonthDays.map(d => [d.date, d] as [string, DayEntry]));

  if (isLoading) return <div className="grid grid-cols-7 gap-1"><Skeleton className="h-16 w-full col-span-7" /></div>;

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5">
        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
          <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1">{d}</div>
        ))}
        {Array.from({ length: startPad }).map((_, i) => <div key={`pad-${i}`} className="h-16 rounded-lg" />)}
        {daysInMonth.map(day => {
          const dateStr = format(day, "yyyy-MM-dd");
          const d = dayMap.get(dateStr);
          const hasTrades = !!d && d.tradeCount > 0;
          const cls = cellColorForMetric(d, metric);
          return (
            <Link key={dateStr} href={`/day/${dateStr}`}>
              <div className={cn(
                "h-16 rounded-lg border cursor-pointer transition-all hover:shadow-sm hover:scale-[1.03] flex flex-col p-1.5",
                hasTrades ? cn(cls, "border-transparent") : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700",
                isToday(day) ? "ring-2 ring-primary" : ""
              )}>
                <span className={cn("text-xs font-medium", isToday(day) ? "text-primary font-bold" : hasTrades ? "text-white/80" : "text-muted-foreground")}>{format(day, "d")}</span>
                {hasTrades && d && (
                  <span className={cn("text-[10px] font-bold mt-auto", hasTrades ? "text-white" : "text-foreground")}>
                    {metric === "pnl" ? fmt$(d.netPnl) : metric === "score" ? (d.behaviorScore ?? "—") : metric === "count" ? `${d.tradeCount}t` : `${Math.round((d.winCount / d.tradeCount) * 100)}%`}
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
      {data?.monthSummary && (
        <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
          <span className="font-medium">{data.monthSummary.tradingDays} trading days</span>
          <span>{data.monthSummary.totalTrades} trades</span>
          <span className={data.monthSummary.totalNetPnl >= 0 ? "text-emerald-600 font-medium" : "text-red-600 font-medium"}>{fmt$(data.monthSummary.totalNetPnl)} net</span>
          <span>{Math.round(data.monthSummary.winRate * 100)}% win rate</span>
        </div>
      )}
    </div>
  );
}

// ── Weekly In Year ────────────────────────────────────────────────────────────

function WeeklyInYear({ year }: { year: number }) {
  const { data, isLoading } = useQuery<{ days: DayEntry[] }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });
  const [sortBy, setSortBy] = useState<"week" | "pnl" | "score" | "trades">("week");
  const [sortAsc, setSortAsc] = useState(true);

  const weeks = useMemo(() => {
    if (!data?.days) return [];
    const dayMap: Map<string, DayEntry> = new Map(data.days.map(d => [d.date, d] as [string, DayEntry]));
    const jan1 = new Date(year, 0, 1);
    const offset = jan1.getDay();
    let cur = new Date(jan1.getTime() - offset * 86400000);
    const result: {
      weekNum: number; dateRange: string; netPnl: number;
      tradeCount: number; winRate: number; avgScore: number | null;
      tradingDays: number;
    }[] = [];
    for (let w = 0; w < 53; w++) {
      const weekStart = new Date(cur);
      const weekEnd = new Date(cur.getTime() + 6 * 86400000);
      const days: DayEntry[] = [];
      for (let d = 0; d < 7; d++) {
        const ds = format(new Date(cur.getTime() + d * 86400000), "yyyy-MM-dd");
        const entry = dayMap.get(ds);
        if (entry && entry.tradeCount > 0) days.push(entry);
      }
      if (days.length > 0 || (weekStart.getFullYear() === year || weekEnd.getFullYear() === year)) {
        const netPnl = days.reduce((s, d) => s + d.netPnl, 0);
        const totalTrades = days.reduce((s, d) => s + d.tradeCount, 0);
        const wins = days.reduce((s, d) => s + d.winCount, 0);
        const scoredDays = days.filter(d => d.behaviorScore != null);
        const avgScore = scoredDays.length > 0 ? Math.round(scoredDays.reduce((s, d) => s + d.behaviorScore!, 0) / scoredDays.length) : null;
        if (days.length > 0) {
          result.push({
            weekNum: w + 1,
            dateRange: `${format(weekStart, "MMM d")}–${format(weekEnd, "MMM d")}`,
            netPnl, tradeCount: totalTrades, tradingDays: days.length,
            winRate: totalTrades > 0 ? (wins / totalTrades) * 100 : 0,
            avgScore,
          });
        }
      }
      cur = new Date(cur.getTime() + 7 * 86400000);
      if (cur.getFullYear() > year && w > 50) break;
    }
    return result;
  }, [data, year]);

  const sorted = useMemo(() => {
    return [...weeks].sort((a, b) => {
      let av: number, bv: number;
      switch (sortBy) {
        case "pnl":    av = a.netPnl; bv = b.netPnl; break;
        case "score":  av = a.avgScore ?? -1; bv = b.avgScore ?? -1; break;
        case "trades": av = a.tradeCount; bv = b.tradeCount; break;
        default:       av = a.weekNum; bv = b.weekNum;
      }
      return sortAsc ? av - bv : bv - av;
    });
  }, [weeks, sortBy, sortAsc]);

  function toggleSort(col: typeof sortBy) {
    if (sortBy === col) setSortAsc(a => !a);
    else { setSortBy(col); setSortAsc(true); }
  }

  const th = "text-left text-[10px] uppercase tracking-wider text-muted-foreground font-medium px-3 py-2 cursor-pointer hover:text-foreground select-none whitespace-nowrap";
  const td = "px-3 py-2 text-sm";

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (weeks.length === 0) return <div className="text-center py-12 text-muted-foreground text-sm">No trade data for {year}. Import trades to see weekly analysis.</div>;

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/30 border-b border-border">
          <tr>
            <th className={th} onClick={() => toggleSort("week")}>Week {sortBy === "week" ? (sortAsc ? "↑" : "↓") : ""}</th>
            <th className={th}>Dates</th>
            <th className={th} onClick={() => toggleSort("pnl")}>Net P&L {sortBy === "pnl" ? (sortAsc ? "↑" : "↓") : ""}</th>
            <th className={th} onClick={() => toggleSort("trades")}>Trades {sortBy === "trades" ? (sortAsc ? "↑" : "↓") : ""}</th>
            <th className={th}>Win Rate</th>
            <th className={th} onClick={() => toggleSort("score")}>Behavior {sortBy === "score" ? (sortAsc ? "↑" : "↓") : ""}</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((w, i) => (
            <tr key={w.weekNum} className={cn("border-b border-border/50 hover:bg-muted/20 transition-colors", i % 2 === 0 ? "" : "bg-muted/10")}>
              <td className={cn(td, "font-medium text-muted-foreground")}>W{w.weekNum}</td>
              <td className={cn(td, "text-muted-foreground text-xs")}>{w.dateRange}</td>
              <td className={cn(td, "font-bold", w.netPnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{fmt$(w.netPnl)}</td>
              <td className={td}>{w.tradeCount}</td>
              <td className={td}>{w.winRate.toFixed(0)}%</td>
              <td className={td}>
                {w.avgScore != null ? (
                  <span className={cn("font-medium", w.avgScore >= 75 ? "text-emerald-600 dark:text-emerald-400" : w.avgScore >= 55 ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400")}>{w.avgScore}</span>
                ) : <span className="text-muted-foreground">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Behavior Heatmap ──────────────────────────────────────────────────────────

function BehaviorHeatmap({ year }: { year: number }) {
  const [view, setView] = useState<"hour" | "weekday">("weekday");
  const { data, isLoading } = useQuery<{ days: DayEntry[] }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const weekdayData = useMemo(() => {
    if (!data?.days) return Array(7).fill(null);
    const days = data.days.filter(d => d.tradeCount > 0 && d.behaviorScore != null);
    return Array.from({ length: 7 }, (_, wd) => {
      const dayEntries = days.filter(d => new Date(d.date + "T12:00:00").getDay() === wd);
      if (dayEntries.length === 0) return null;
      const avgScore = Math.round(dayEntries.reduce((s, d) => s + d.behaviorScore!, 0) / dayEntries.length);
      const avgPnl = dayEntries.reduce((s, d) => s + d.netPnl, 0) / dayEntries.length;
      return { avgScore, avgPnl, count: dayEntries.length };
    });
  }, [data]);

  const WEEKDAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  if (isLoading) return <Skeleton className="h-40 w-full" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={() => setView("weekday")} className={cn("px-3 py-1.5 rounded-lg text-xs font-medium transition-colors", view === "weekday" ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground hover:bg-muted")}>By Day of Week</button>
        <button onClick={() => setView("hour")} className={cn("px-3 py-1.5 rounded-lg text-xs font-medium transition-colors", view === "hour" ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground hover:bg-muted")}>By Hour</button>
      </div>
      {view === "weekday" && (
        <div className="grid grid-cols-7 gap-2">
          {WEEKDAY_LABELS.map((label, wd) => {
            const d = weekdayData[wd];
            const scoreColor = d ? (d.avgScore >= 75 ? "bg-emerald-400" : d.avgScore >= 55 ? "bg-amber-400" : "bg-red-400") : "bg-slate-100 dark:bg-slate-800";
            return (
              <div key={wd} className={cn("rounded-xl p-3 flex flex-col gap-1", scoreColor, d ? "text-white" : "")}>
                <p className={cn("text-[10px] font-medium", d ? "text-white/80" : "text-muted-foreground")}>{label.slice(0, 3)}</p>
                {d ? (
                  <>
                    <p className="text-xl font-bold">{d.avgScore}</p>
                    <p className="text-[10px] text-white/70">{d.count} days</p>
                    <p className={cn("text-[10px] font-medium", d.avgPnl >= 0 ? "text-white" : "text-white/70")}>{d.avgPnl >= 0 ? "+" : ""}{fmt$(d.avgPnl)} avg</p>
                  </>
                ) : <p className="text-xs text-muted-foreground mt-1">No data</p>}
              </div>
            );
          })}
        </div>
      )}
      {view === "hour" && (
        <div className="flex flex-col items-center justify-center py-12 gap-2">
          <p className="text-sm text-muted-foreground">Hourly behavior analysis requires trade timestamp data.</p>
          <p className="text-xs text-muted-foreground">Import trades with exact timestamps to unlock this view.</p>
        </div>
      )}
    </div>
  );
}

// ── Risk Heatmap ─────────────────────────────────────────────────────────────

function RiskHeatmap({ year }: { year: number }) {
  const [tooltip, setTooltip] = useState<{ day: DayEntry; x: number; y: number } | null>(null);

  const { data, isLoading } = useQuery<{ days: DayEntry[] }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });

  if (isLoading) return <Skeleton className="h-28 w-full" />;

  const dayMap: Map<string, DayEntry> = new Map((data?.days ?? []).map(d => [d.date, d] as [string, DayEntry]));

  function riskColor(d: DayEntry | undefined): string {
    if (!d || d.tradeCount === 0) return "bg-slate-100 dark:bg-slate-800";
    const winRate = d.tradeCount > 0 ? d.winCount / d.tradeCount : 0;
    const isHighFreq = d.tradeCount >= 10;
    if (d.netPnl < -200 || (winRate < 0.3 && d.tradeCount >= 3)) return "bg-red-500";
    if (d.netPnl < -50 || isHighFreq) return "bg-amber-400";
    if (d.netPnl >= 0 && winRate >= 0.5) return "bg-emerald-400";
    return "bg-slate-300 dark:bg-slate-600";
  }

  const jan1 = new Date(year, 0, 1);
  const startOffset = jan1.getDay();
  const cells: (string | null)[] = Array(startOffset).fill(null);
  const dec31 = new Date(year, 11, 31);
  let cur = new Date(jan1);
  while (cur <= dec31) { cells.push(format(cur, "yyyy-MM-dd")); cur = new Date(cur.getTime() + 86400000); }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const monthCols: { label: string; col: number }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const first = week.find(d => d !== null);
    if (!first) return;
    const m = new Date(first).getMonth();
    if (m !== lastMonth) { monthCols.push({ label: MONTH_NAMES[m], col: wi }); lastMonth = m; }
  });

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <div className="inline-block">
          <div className="flex mb-1" style={{ paddingLeft: 20 }}>
            {weeks.map((_, wi) => {
              const lbl = monthCols.find(m => m.col === wi);
              return <div key={wi} className="text-[9px] text-muted-foreground uppercase shrink-0" style={{ width: 15, marginRight: 2 }}>{lbl?.label ?? ""}</div>;
            })}
          </div>
          <div className="flex gap-0.5">
            <div className="flex flex-col gap-0.5 mr-1 shrink-0">
              {DAY_LABELS.map((d, i) => <div key={i} className="text-[9px] text-muted-foreground/50 flex items-center justify-end pr-0.5" style={{ width: 14, height: 15 }}>{d}</div>)}
            </div>
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-0.5 shrink-0">
                {week.map((dateStr, di) => {
                  if (!dateStr) return <div key={di} style={{ width: 13, height: 13 }} />;
                  const d = dayMap.get(dateStr);
                  return (
                    <button key={di} className={cn("rounded-sm transition-all hover:scale-125 hover:z-10", riskColor(d))}
                      style={{ width: 13, height: 13 }}
                      onClick={() => dateStr && (window.location.href = `/trader-behavior/day/${dateStr}`)}
                      onMouseEnter={e => d && d.tradeCount > 0 && setTooltip({ day: d, x: e.clientX, y: e.clientY })}
                      onMouseLeave={() => setTooltip(null)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 mt-3 text-[10px] text-muted-foreground flex-wrap" style={{ paddingLeft: 20 }}>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-500 inline-block" />High risk</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" />Elevated</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400 inline-block" />Clean</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800 inline-block border" />No trades</span>
          </div>
        </div>
      </div>
      {tooltip && (
        <div className="fixed z-50 pointer-events-none bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5" style={{ left: tooltip.x + 14, top: tooltip.y - 72 }}>
          <div className="font-semibold">{tooltip.day.date}</div>
          <div className="text-muted-foreground">{tooltip.day.tradeCount} trades</div>
          <div className={tooltip.day.netPnl >= 0 ? "text-emerald-600" : "text-red-600"}>{fmt$(tooltip.day.netPnl)}</div>
          <div className="text-muted-foreground">{Math.round((tooltip.day.winCount / tooltip.day.tradeCount) * 100)}% win</div>
        </div>
      )}
    </div>
  );
}

// ── Main Heatmaps Page ────────────────────────────────────────────────────────

const SECTIONS: { key: HeatSection; label: string }[] = [
  { key: "yearly",   label: "Yearly"         },
  { key: "monthly",  label: "Monthly"        },
  { key: "weekly",   label: "Weekly in Year" },
  { key: "behavior", label: "Behavior"       },
  { key: "risk",     label: "Risk"           },
];

export default function Heatmaps() {
  const { t } = useI18n();
  const [section, setSection] = useState<HeatSection>("yearly");
  const [yearMetric, setYearMetric] = useState<YearMetric>("pnl");
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date());
  const [timeRange, setTimeRange] = useTimeRange("1y");

  useEffect(() => {
    const targetYear = new Date(timeRange.from + "T12:00:00").getFullYear();
    setViewYear(targetYear);
    setViewMonth(new Date(timeRange.from + "T12:00:00"));
  }, [timeRange.from]);

  const navigate = (date: string) => { window.location.href = `/trader-behavior/day/${date}`; };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Heatmaps</h1>
          <p className="text-sm text-muted-foreground mt-1">Visual analysis of your trading performance across time.</p>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["3m", "6m", "1y", "ytd", "all"]}
          compact
        />
      </div>

      {/* Section tabs */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto -mx-4 md:-mx-8 px-4 md:px-8 no-scrollbar">
        {SECTIONS.map(({ key, label }) => (
          <button key={key} onClick={() => setSection(key)} className={cn(
            "px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-all shrink-0",
            section === key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
          )}>{label}</button>
        ))}
      </div>

      {/* Yearly */}
      {section === "yearly" && (
        <div className="space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1">
              <Button variant="ghost" size="icon" onClick={() => setViewYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="w-20 text-center font-semibold text-sm">{viewYear}</span>
              <Button variant="ghost" size="icon" onClick={() => setViewYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {YEAR_METRIC_LABELS.map(({ key, label }) => (
                <button key={key} onClick={() => setYearMetric(key)} className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0",
                  yearMetric === key ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground hover:bg-muted"
                )}>{label}</button>
              ))}
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-5">
            <YearHeatmap year={viewYear} metric={yearMetric} onDrillDay={navigate} rangeFrom={timeRange.from} rangeTo={timeRange.to} />
          </div>
        </div>
      )}

      {/* Monthly */}
      {section === "monthly" && (
        <div className="space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1">
              <Button variant="ghost" size="icon" onClick={() => setViewMonth(d => subMonths(d, 1))}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="w-36 text-center font-semibold text-sm">{format(viewMonth, "MMMM yyyy")}</span>
              <Button variant="ghost" size="icon" onClick={() => setViewMonth(d => addMonths(d, 1))}><ChevronRight className="h-4 w-4" /></Button>
            </div>
            <div className="flex items-center gap-1">
              {YEAR_METRIC_LABELS.map(({ key, label }) => (
                <button key={key} onClick={() => setYearMetric(key)} className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors",
                  yearMetric === key ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground hover:bg-muted"
                )}>{label}</button>
              ))}
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-5">
            <MonthHeatmap month={viewMonth} metric={yearMetric} rangeFrom={timeRange.from} rangeTo={timeRange.to} />
          </div>
        </div>
      )}

      {/* Weekly in Year */}
      {section === "weekly" && (
        <div className="space-y-5">
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1 w-fit">
            <Button variant="ghost" size="icon" onClick={() => setViewYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="w-20 text-center font-semibold text-sm">{viewYear}</span>
            <Button variant="ghost" size="icon" onClick={() => setViewYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <WeeklyInYear year={viewYear} />
        </div>
      )}

      {/* Behavior */}
      {section === "behavior" && (
        <div className="space-y-5">
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1 w-fit">
            <Button variant="ghost" size="icon" onClick={() => setViewYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="w-20 text-center font-semibold text-sm">{viewYear}</span>
            <Button variant="ghost" size="icon" onClick={() => setViewYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4">Behavior by Day of Week</h3>
            <BehaviorHeatmap year={viewYear} />
          </div>
        </div>
      )}

      {/* Risk */}
      {section === "risk" && (
        <div className="space-y-5">
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1 w-fit">
            <Button variant="ghost" size="icon" onClick={() => setViewYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="w-20 text-center font-semibold text-sm">{viewYear}</span>
            <Button variant="ghost" size="icon" onClick={() => setViewYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-foreground">Risk Heatmap {viewYear}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Red = high-loss or low win-rate days. Amber = elevated frequency or drawdown. Green = clean execution.</p>
            </div>
            <RiskHeatmap year={viewYear} />
          </div>
        </div>
      )}

    </div>
  );
}
