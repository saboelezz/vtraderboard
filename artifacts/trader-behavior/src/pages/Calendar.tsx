import { useState, useEffect, useMemo } from "react";
import { Link } from "wouter";
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  eachDayOfInterval, isToday, addYears, subYears,
} from "date-fns";
import {
  ChevronLeft, ChevronRight, BrainCircuit, Flame,
  CalendarDays, ArrowLeft,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useGetTbaCalendar, useGetTbaBehaviorInsights } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import TimeRangePicker, { useTimeRange } from "@/components/TimeRangePicker";

type CalView = "score" | "pnl";
type DashView = "year" | "month";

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

function fmt$(n: number): string {
  const abs = Math.abs(n);
  const s = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : abs.toFixed(0);
  return (n < 0 ? "-$" : "$") + s;
}
function scoreLabel(score: number | null | undefined): string {
  if (score == null) return "";
  if (score >= 75) return "disciplined";
  if (score >= 55) return "mixed";
  return "reactive";
}
function scoreColor(score: number | null | undefined): string {
  if (score == null) return "text-muted-foreground";
  if (score >= 75) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 55) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}
function scoreBg(score: number | null | undefined): string {
  if (score == null) return "bg-muted/10 border-border/50";
  if (score >= 75) return "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800";
  if (score >= 55) return "bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800";
  return "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800";
}
function pnlColor(pnl: number): string {
  return pnl > 0 ? "text-emerald-600 dark:text-emerald-400"
    : pnl < 0 ? "text-red-600 dark:text-red-400"
    : "text-muted-foreground";
}
function pnlBg(pnl: number): string {
  return pnl > 0 ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800"
    : pnl < 0 ? "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800"
    : "bg-muted/10 border-border/50";
}
function heatColor(score: number | null, pnl: number | null, view: CalView): string {
  if (view === "pnl") {
    if (pnl == null) return "bg-slate-100 dark:bg-slate-800";
    if (pnl > 0) return "bg-emerald-400/80";
    if (pnl < 0) return "bg-red-400/80";
    return "bg-slate-200";
  }
  if (score == null) return "bg-slate-100 dark:bg-slate-800";
  if (score >= 75) return "bg-emerald-400/80";
  if (score >= 55) return "bg-amber-400/80";
  return "bg-red-400/80";
}

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTH_NAMES_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const MINI_DAY_LABELS = ["S","M","T","W","T","F","S"];

interface DayTooltip {
  day: DayEntry;
  x: number;
  y: number;
}

function MiniMonthPanel({
  year, monthIdx, dayMap, calView, onZoomMonth, onTooltipChange,
}: {
  year: number;
  monthIdx: number;
  dayMap: Map<string, DayEntry>;
  calView: CalView;
  onZoomMonth: (d: Date) => void;
  onTooltipChange: (t: DayTooltip | null) => void;
}) {
  const first = new Date(year, monthIdx, 1);
  const last = new Date(year, monthIdx + 1, 0);
  const startPad = first.getDay();
  const totalDays = last.getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const monthEntries = cells
    .filter((d): d is number => d != null)
    .map(d => dayMap.get(`${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`))
    .filter((e): e is DayEntry => !!e && e.tradeCount > 0);
  const monthNet = monthEntries.reduce((s, e) => s + e.netPnl, 0);
  const monthTrades = monthEntries.reduce((s, e) => s + e.tradeCount, 0);

  return (
    <button
      type="button"
      onClick={() => onZoomMonth(first)}
      className="group text-left w-full bg-card border border-border rounded-xl p-3 hover-elevate transition-all cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-primary/40"
      data-testid={`button-mini-month-${monthIdx}`}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-foreground">{MONTH_NAMES[monthIdx]}</span>
        {monthTrades > 0 ? (
          <span className={cn("text-[10px] font-medium tabular-nums", pnlColor(monthNet))}>
            {monthNet >= 0 ? "+" : ""}{fmt$(monthNet)}
          </span>
        ) : (
          <span className="text-[9px] text-muted-foreground/60">—</span>
        )}
      </div>
      <div className="grid grid-cols-7 gap-px">
        {MINI_DAY_LABELS.map((d, i) => (
          <div key={i} className="text-[8px] text-muted-foreground/50 text-center leading-3">{d}</div>
        ))}
        {cells.map((d, i) => {
          if (d == null) return <div key={i} className="aspect-square" />;
          const dateStr = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const entry = dayMap.get(dateStr);
          const hasTrades = !!entry && entry.tradeCount > 0;
          const cls = hasTrades
            ? heatColor(entry.behaviorScore, entry.netPnl, calView)
            : "bg-muted/30 dark:bg-slate-800/40";
          return (
            <div
              key={i}
              className={cn(
                "aspect-square rounded-[2px] transition-transform duration-100 hover:scale-150 hover:z-10 hover:ring-1 hover:ring-primary/40 relative cursor-pointer",
                cls,
              )}
              onMouseEnter={(e) => {
                if (hasTrades && entry) onTooltipChange({ day: entry, x: e.clientX, y: e.clientY });
              }}
              onMouseMove={(e) => {
                if (hasTrades && entry) onTooltipChange({ day: entry, x: e.clientX, y: e.clientY });
              }}
              onMouseLeave={() => onTooltipChange(null)}
              data-testid={`cell-mini-${dateStr}`}
            />
          );
        })}
      </div>
    </button>
  );
}

function YearGridView({ year, calView, onZoomMonth }: {
  year: number;
  calView: CalView;
  onZoomMonth: (d: Date) => void;
}) {
  const { t } = useI18n();
  const [tooltip, setTooltip] = useState<DayTooltip | null>(null);

  const { data, isLoading } = useQuery<{
    year: string; days: DayEntry[];
    yearSummary: { totalNetPnl: number; totalTrades: number; winRate: number; tradingDays: number };
  }>({
    queryKey: ["tba-calendar-year", year],
    queryFn: () => fetch(`/api/tba/calendar-year?year=${year}`).then(r => r.json()),
    staleTime: 60_000,
  });

  const dayMap = useMemo(
    () => new Map<string, DayEntry>((data?.days ?? []).map(d => [d.date, d] as [string, DayEntry])),
    [data?.days],
  );

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-5 w-48" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const summary = data?.yearSummary;

  return (
    <div className="space-y-4 animate-in fade-in-0 duration-200">
      {summary && summary.tradingDays > 0 ? (
        <div className="flex items-center gap-4 flex-wrap text-xs text-muted-foreground">
          <span className={cn("font-semibold text-sm tabular-nums", pnlColor(summary.totalNetPnl))}>
            {summary.totalNetPnl >= 0 ? "+" : ""}{fmt$(summary.totalNetPnl)} {t("calendar.netShort")}
          </span>
          <span>
            {summary.tradingDays} {t("calendar.tradingDays")} · {summary.totalTrades} {t("calendar.tradesShort")} · {Math.round(summary.winRate * 100)}% {t("calendar.winShort")}
          </span>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{t("calendar.noTradesYear")}</p>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {Array.from({ length: 12 }).map((_, mi) => (
          <MiniMonthPanel
            key={mi}
            year={year}
            monthIdx={mi}
            dayMap={dayMap}
            calView={calView}
            onZoomMonth={onZoomMonth}
            onTooltipChange={setTooltip}
          />
        ))}
      </div>

      <div className="flex items-center gap-3 mt-2 text-[10px] text-muted-foreground flex-wrap">
        {calView === "score" ? (
          <>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400/80 inline-block" />{t("calendar.legendDisciplined")}</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400/80 inline-block" />{t("calendar.legendMixed")}</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400/80 inline-block" />{t("calendar.legendReactive")}</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-muted/30 dark:bg-slate-800/40 inline-block border border-border/40" />{t("calendar.legendNone")}</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400/80 inline-block" />{t("calendar.legendProfit")}</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-400/80 inline-block" />{t("calendar.legendLoss")}</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-muted/30 dark:bg-slate-800/40 inline-block border border-border/40" />{t("calendar.legendNone")}</span>
          </>
        )}
      </div>

      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5 animate-in fade-in-0 duration-100"
          style={{ left: Math.min(tooltip.x + 14, window.innerWidth - 180), top: Math.max(tooltip.y - 80, 8) }}
        >
          <div className="font-semibold text-foreground">{tooltip.day.date}</div>
          {tooltip.day.behaviorScore != null && (
            <div className={scoreColor(tooltip.day.behaviorScore)}>
              {t("calendar.score")} {tooltip.day.behaviorScore} · {scoreLabel(tooltip.day.behaviorScore)}
            </div>
          )}
          <div className="text-muted-foreground">{tooltip.day.tradeCount} {t("calendar.tradesShort")}</div>
          <div className={pnlColor(tooltip.day.netPnl)}>{fmt$(tooltip.day.netPnl)} {t("calendar.netShort")}</div>
          {(tooltip.day.fees ?? 0) > 0 && (
            <div className="text-amber-500">-{fmt$(tooltip.day.fees!)} {t("calendar.fees")}</div>
          )}
        </div>
      )}
    </div>
  );
}

function MonthView({
  currentDate, calView, calendarData, isLoadingCalendar, rangeFrom, rangeTo, expanded,
}: {
  currentDate: Date;
  calView: CalView;
  calendarData:
    | { days: DayEntry[]; monthSummary: { totalNetPnl: number; totalFees?: number; totalTrades: number; winRate: number; tradingDays: number } }
    | undefined;
  isLoadingCalendar: boolean;
  rangeFrom?: string;
  rangeTo?: string;
  expanded?: boolean;
}) {
  const { t } = useI18n();
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPad = monthStart.getDay();
  const cellHeight = expanded ? "h-28 sm:h-32" : "h-20";

  if (isLoadingCalendar) return (
    <div className="grid grid-cols-7 gap-1.5">
      {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
        <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1.5">{d}</div>
      ))}
      {Array.from({ length: 28 }).map((_, i) => (
        <Skeleton key={i} className={cn("rounded-xl", cellHeight)} />
      ))}
    </div>
  );

  const filteredDays = (calendarData?.days ?? []).filter(d => {
    if (rangeFrom && d.date < rangeFrom) return false;
    if (rangeTo && d.date > rangeTo) return false;
    return true;
  });
  const dayMap = new Map<string, DayEntry>(filteredDays.map(d => [d.date, d] as [string, DayEntry]));

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5">
        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
          <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1.5">{d}</div>
        ))}
        {Array.from({ length: startPad }).map((_, i) => <div key={`pad-${i}`} className={cn("rounded-xl", cellHeight)} />)}
        {daysInMonth.map(day => {
          const dateStr = format(day, "yyyy-MM-dd");
          const data = dayMap.get(dateStr);
          const hasTrades = !!data && data.tradeCount > 0;
          const score = hasTrades ? data.behaviorScore : null;
          const pnl = hasTrades ? data.netPnl : null;
          const cellBg = hasTrades
            ? (calView === "score" ? scoreBg(score) : pnlBg(pnl ?? 0))
            : "bg-muted/5 border-border/30 hover:bg-muted/20";
          const winRate = hasTrades && data!.tradeCount > 0
            ? Math.round((data!.winCount / data!.tradeCount) * 100)
            : null;

          if (expanded) {
            return (
              <Link key={dateStr} href={`/day/${dateStr}`}>
                <div
                  className={cn(
                    "rounded-xl border p-2.5 cursor-pointer transition-all hover:shadow-md hover:scale-[1.02] flex flex-col gap-1",
                    cellHeight, cellBg, isToday(day) ? "ring-2 ring-primary/50" : "",
                  )}
                  data-testid={`cell-day-${dateStr}`}
                >
                  <div className="flex justify-between items-start">
                    <span className={cn("text-xs font-semibold", isToday(day) ? "text-primary" : "text-muted-foreground")}>
                      {format(day, "d")}
                    </span>
                    {hasTrades && score != null && (
                      <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-background/60", scoreColor(score))}>
                        {score}
                      </span>
                    )}
                  </div>
                  {hasTrades ? (
                    <div className="flex flex-col flex-1 justify-end gap-0.5">
                      <span className={cn("text-base sm:text-lg font-bold leading-none tabular-nums", pnlColor(pnl ?? 0))}>
                        {fmt$(pnl ?? 0)}
                      </span>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
                        <span>{data!.tradeCount}t</span>
                        {winRate != null && <span>{winRate}% {t("calendar.winShort")}</span>}
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex items-end">
                      <span className="text-[10px] text-muted-foreground/50">—</span>
                    </div>
                  )}
                </div>
              </Link>
            );
          }

          // Compact (non-expanded) cell — preserves original toggleable look
          const primaryVal = calView === "score"
            ? (score != null ? String(score) : hasTrades ? `${data!.tradeCount}t` : null)
            : (pnl != null ? fmt$(pnl) : null);
          const primaryColor = calView === "score" ? scoreColor(score) : pnlColor(pnl ?? 0);

          return (
            <Link key={dateStr} href={`/day/${dateStr}`}>
              <div className={cn(
                "h-20 rounded-xl border p-2 cursor-pointer transition-all hover:shadow-sm hover:scale-[1.02] flex flex-col",
                cellBg, isToday(day) ? "ring-2 ring-primary/50" : "",
              )} data-testid={`cell-day-${dateStr}`}>
                <div className="flex justify-between items-start">
                  <span className={cn("text-xs font-medium", isToday(day) ? "text-primary font-bold" : "text-muted-foreground")}>{format(day, "d")}</span>
                  {hasTrades && calView === "pnl" && <span className="text-[10px] text-muted-foreground">{data!.tradeCount}t</span>}
                </div>
                {primaryVal && (
                  <div className="flex flex-col flex-1 justify-between mt-1">
                    <span className={cn("text-lg font-bold leading-none", primaryColor)}>{primaryVal}</span>
                    {calView === "score" && data?.topTags?.slice(0, 1).map((tag: string) => (
                      <span key={tag} className="text-[8px] px-1 py-0.5 rounded bg-background/40 text-muted-foreground truncate">{tag}</span>
                    ))}
                  </div>
                )}
              </div>
            </Link>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
        {calView === "score" ? (
          <>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block" />Disciplined 75+</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-100 border border-amber-300 inline-block" />Mixed 55–74</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-100 border border-red-300 inline-block" />Reactive {"<55"}</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block" />Profit</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-100 border border-red-300 inline-block" />Loss</span>
          </>
        )}
      </div>
    </div>
  );
}

export default function Calendar() {
  const [dashView, setDashView] = useState<DashView>("month");
  const [zoomedFromYear, setZoomedFromYear] = useState(false);
  const [calView, setCalView] = useState<CalView>("pnl");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [timeRange, setTimeRange] = useTimeRange("30d");
  const [animKey, setAnimKey] = useState(0);
  const { t } = useI18n();

  useEffect(() => {
    const targetDate = new Date(timeRange.from + "T12:00:00");
    setCurrentDate(targetDate);
    const daySpan = (new Date(timeRange.to).getTime() - new Date(timeRange.from).getTime()) / 86400000;
    setDashView(daySpan > 180 ? "year" : "month");
    setZoomedFromYear(false);
  }, [timeRange.from, timeRange.to]);

  const year = currentDate.getFullYear();
  const monthStr = format(currentDate, "yyyy-MM");

  const { data: calendarData, isLoading: isLoadingCalendar } = useGetTbaCalendar({ month: monthStr });
  const { data: insightsData, isLoading: isLoadingInsights } = useGetTbaBehaviorInsights({ period: "month" });

  const days = (calendarData?.days ?? []) as unknown as DayEntry[];
  const tradingDays = days.filter((d: DayEntry) => d.tradeCount > 0);
  const avgScore = tradingDays.length
    ? Math.round(tradingDays.reduce((s: number, d: DayEntry) => s + (d.behaviorScore ?? 50), 0) / tradingDays.length)
    : null;
  const summary = calendarData?.monthSummary;

  const allInsights = insightsData?.insights ?? [];
  const coachInsights = [
    ...allInsights.filter((i) => i.severity === "critical" || i.severity === "warning"),
    ...allInsights.filter((i) => i.severity === "positive"),
  ].slice(0, 5);

  const handleZoomMonth = (date: Date) => {
    setCurrentDate(date);
    setDashView("month");
    setZoomedFromYear(true);
    setAnimKey(k => k + 1);
  };

  const handleBackToYear = () => {
    setDashView("year");
    setZoomedFromYear(false);
    setAnimKey(k => k + 1);
  };

  const handleSelectView = (v: DashView) => {
    setDashView(v);
    setZoomedFromYear(false);
    setAnimKey(k => k + 1);
  };

  return (
    <div className="pb-10 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-bold text-foreground">{t("nav.calendar")}</h1>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["30d", "3m", "6m", "1y", "ytd", "all"]}
          compact
        />
      </div>

      {zoomedFromYear && (
        <div className="flex items-center gap-2 text-xs animate-in fade-in-0 slide-in-from-left-2 duration-200">
          <button
            type="button"
            onClick={handleBackToYear}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted/30 transition-colors text-foreground font-medium"
            data-testid="button-back-to-year"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("calendar.backToYear")}
          </button>
          <span className="text-muted-foreground">/</span>
          <span className="text-muted-foreground">{year}</span>
          <span className="text-muted-foreground">/</span>
          <span className="font-semibold text-foreground">{MONTH_NAMES_FULL[currentDate.getMonth()]}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
            <button
              onClick={() => handleSelectView("year")}
              className={cn("px-3 py-1.5 font-medium transition-colors", dashView === "year" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
              data-testid="button-view-year"
            >{t("calendar.yearView")}</button>
            <button
              onClick={() => handleSelectView("month")}
              className={cn("px-3 py-1.5 font-medium transition-colors", dashView === "month" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
              data-testid="button-view-month"
            >{t("calendar.monthView")}</button>
          </div>
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => dashView === "year"
                ? setCurrentDate(d => subYears(d, 1))
                : setCurrentDate(d => subMonths(d, 1))}
              data-testid="button-prev"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-32 text-center font-semibold tracking-tight text-sm">
              {dashView === "year" ? String(year) : format(currentDate, "MMMM yyyy")}
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => dashView === "year"
                ? setCurrentDate(d => addYears(d, 1))
                : setCurrentDate(d => addMonths(d, 1))}
              data-testid="button-next"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {dashView === "month" && avgScore != null && (
            <div className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium", scoreBg(avgScore))}>
              <Flame className={cn("h-3 w-3", scoreColor(avgScore))} />
              <span className={scoreColor(avgScore)}>avg {avgScore} · {scoreLabel(avgScore)}</span>
            </div>
          )}
        </div>
        <div className="flex items-center rounded-lg border border-border overflow-hidden text-xs">
          <button
            onClick={() => setCalView("score")}
            className={cn("px-3 py-1.5 font-medium transition-colors", calView === "score" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
            data-testid="button-toggle-behavior"
          >{t("calendar.behaviorToggle")}</button>
          <button
            onClick={() => setCalView("pnl")}
            className={cn("px-3 py-1.5 font-medium transition-colors", calView === "pnl" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
            data-testid="button-toggle-pnl"
          >{t("calendar.pnlToggle")}</button>
        </div>
      </div>

      {dashView === "year" ? (
        <div
          key={`year-${animKey}`}
          className="bg-card border border-border rounded-xl p-5 animate-in fade-in-0 zoom-in-95 duration-300"
        >
          <YearGridView year={year} calView={calView} onZoomMonth={handleZoomMonth} />
        </div>
      ) : (
        <div
          key={`month-${animKey}`}
          className={cn(
            "grid grid-cols-1 xl:grid-cols-4 gap-6",
            zoomedFromYear
              ? "animate-in fade-in-0 zoom-in-95 duration-300"
              : "animate-in fade-in-0 duration-200",
          )}
          style={zoomedFromYear ? { transformOrigin: "center top" } : undefined}
        >
          <div className={cn("bg-card border border-border rounded-xl p-5", zoomedFromYear ? "xl:col-span-4" : "xl:col-span-3")}>
            {zoomedFromYear && (
              <p className="text-[11px] text-muted-foreground mb-3">{t("calendar.jumpToDay")}</p>
            )}
            <MonthView
              currentDate={currentDate}
              calView={calView}
              calendarData={calendarData as { days: DayEntry[]; monthSummary: { totalNetPnl: number; totalFees?: number; totalTrades: number; winRate: number; tradingDays: number } } | undefined}
              isLoadingCalendar={isLoadingCalendar}
              rangeFrom={timeRange.from}
              rangeTo={timeRange.to}
              expanded={zoomedFromYear}
            />
          </div>
          {!zoomedFromYear && (
            <div className="xl:col-span-1 space-y-3">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">AI Coach</h2>
              </div>
              {isLoadingInsights ? (
                <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>
              ) : coachInsights.length > 0 ? (
                <div className="space-y-2.5">
                  {coachInsights.map((insight) => (
                    <div key={insight.id} className={cn("p-3 rounded-xl border space-y-1",
                      insight.severity === "critical" ? "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800"
                      : insight.severity === "warning" ? "bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800"
                      : "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800",
                    )}>
                      <p className={cn("font-semibold text-[10px] uppercase tracking-wide",
                        insight.severity === "critical" ? "text-red-700 dark:text-red-400"
                        : insight.severity === "warning" ? "text-amber-700 dark:text-amber-400"
                        : "text-emerald-700 dark:text-emerald-400",
                      )}>{insight.title}</p>
                      <p className="text-muted-foreground leading-relaxed text-xs">{insight.description}</p>
                      {insight.dataPoint && <p className="text-[10px] font-mono text-foreground/60">{insight.dataPoint}</p>}
                      {insight.action && <p className="text-[10px] text-foreground/70 pt-1 border-t border-border/40">→ {insight.action}</p>}
                    </div>
                  ))}
                </div>
              ) : tradingDays.length === 0 ? (
                <p className="text-xs text-muted-foreground leading-relaxed">No trades this month yet. Import trades and tag them to unlock coaching.</p>
              ) : (
                <p className="text-xs text-muted-foreground leading-relaxed">Tag your trades to unlock behavioral coaching.</p>
              )}
              {summary && tradingDays.length > 0 && (
                <div className="pt-3 border-t border-border space-y-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Month stats</p>
                  <div className="grid grid-cols-2 gap-1.5 text-xs text-center">
                    <div className="p-2 rounded-lg bg-muted/30">
                      <p className="text-base font-bold">{summary.tradingDays}</p>
                      <p className="text-muted-foreground text-[10px]">days</p>
                    </div>
                    <div className="p-2 rounded-lg bg-muted/30">
                      <p className="text-base font-bold">{summary.totalTrades}</p>
                      <p className="text-muted-foreground text-[10px]">trades</p>
                    </div>
                    <div className="p-2 rounded-lg bg-muted/30 col-span-2">
                      <p className={cn("text-base font-bold", pnlColor(summary.totalNetPnl))}>{fmt$(summary.totalNetPnl)}</p>
                      <p className="text-muted-foreground text-[10px]">net P&L</p>
                    </div>
                    {(summary.totalFees ?? 0) > 0 && (
                      <div className="p-2 rounded-lg bg-amber-500/5 border border-amber-500/20 col-span-2">
                        <p className="text-base font-bold text-amber-600 dark:text-amber-400">-{fmt$(summary.totalFees!)}</p>
                        <p className="text-muted-foreground text-[10px]">total expenses</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
