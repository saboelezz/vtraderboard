import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  BarChart, Bar, Cell,
} from "recharts";
import { useI18n } from "@/lib/i18n";
import TimeRangePicker, { useTimeRange, buildRangeQuery } from "@/components/TimeRangePicker";

interface TrendsData {
  rollingPnl7d: { date: string; dailyPnl: number; cumulativePnl: number }[];
  rollingPnl30d: { date: string; dailyPnl: number; cumulativePnl: number }[];
  rollingPnl90d: { date: string; dailyPnl: number; cumulativePnl: number }[];
  winRateTrend: { date: string; winRate: number; tradeCount: number }[];
  avgSizeTrend: { date: string; avgSize: number; tradeCount: number }[];
  dowPerformance: { day: string; dayIndex: number; avgPnl: number; winRate: number; tradeCount: number }[];
}

type PnlView = "7d" | "30d" | "90d";

export default function Trends() {
  const { t } = useI18n();
  const [timeRange, setTimeRange] = useTimeRange("30d");
  const pnlView: PnlView = timeRange.preset === "7d" ? "7d" : timeRange.preset === "3m" ? "90d" : "30d";

  const rangeParams = buildRangeQuery(timeRange);
  const { data, isLoading, isError } = useQuery<TrendsData>({
    queryKey: ["trends", rangeParams],
    queryFn: async () => { const r = await fetch(`/api/tba/trends?${rangeParams}`); if (!r.ok) throw new Error("Failed to fetch trends"); return r.json(); },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("trends.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("trends.subtitle")}</p>
        </div>
        <div className="space-y-4">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("trends.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("trends.subtitle")}</p>
        </div>
        <div className="card p-8 flex items-center justify-center min-h-[300px]">
          <p className="text-destructive">Failed to load trends data. Please try again later.</p>
        </div>
      </div>
    );
  }

  const hasData = data && (data.rollingPnl30d.length > 0 || data.winRateTrend.length > 0);

  if (!hasData) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("trends.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("trends.subtitle")}</p>
        </div>
        <div className="card p-8 flex items-center justify-center min-h-[400px]">
          <div className="text-center space-y-2">
            <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto" />
            <p className="text-muted-foreground">{t("trends.noData")}</p>
          </div>
        </div>
      </div>
    );
  }

  const pnlData = pnlView === "7d" ? data.rollingPnl7d : pnlView === "30d" ? data.rollingPnl30d : data.rollingPnl90d;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("trends.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("trends.subtitle")}</p>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["7d", "30d", "3m"]}
          compact
        />
      </div>

      <div className="card p-5 space-y-3">
        <h2 className="text-sm font-semibold">{t("trends.rollingPnl")}</h2>
        {pnlData.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={pnlData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <Tooltip
                contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
              />
              <Line type="monotone" dataKey="cumulativePnl" name={t("trends.cumulative")} stroke="#06b6d4" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="dailyPnl" name={t("trends.daily")} stroke="#8b5cf6" strokeWidth={1} dot={false} opacity={0.5} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-muted-foreground py-8 text-center">{t("trends.noData")}</p>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold">{t("trends.winRateTrend")}</h2>
          {data.winRateTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={data.winRateTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={{ fontSize: 9 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip
                  contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                  formatter={(v: number) => [`${v}%`, "Win Rate"]}
                />
                <Line type="monotone" dataKey="winRate" stroke="#22c55e" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground py-8 text-center">{t("trends.noData")}</p>
          )}
        </div>

        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold">{t("trends.avgSizeTrend")}</h2>
          {data.avgSizeTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={data.avgSizeTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={{ fontSize: 9 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" tickFormatter={v => `$${v >= 1000 ? `${(v/1000).toFixed(0)}k` : v}`} />
                <Tooltip
                  contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                  formatter={(v: number) => [`$${v.toFixed(2)}`, "Avg Size"]}
                />
                <Line type="monotone" dataKey="avgSize" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground py-8 text-center">{t("trends.noData")}</p>
          )}
        </div>
      </div>

      {data.dowPerformance.length > 0 && (
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold">{t("trends.dowPerformance")}</h2>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data.dowPerformance}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <Tooltip
                contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                formatter={(v: number, name: string) => [name === "avgPnl" ? `${v >= 0 ? "+" : ""}${v.toFixed(2)}` : `${v}%`, name === "avgPnl" ? "Avg P&L" : "Win Rate"]}
              />
              <Bar dataKey="avgPnl" name="avgPnl" radius={[4, 4, 0, 0]}>
                {data.dowPerformance.map((d, i) => (
                  <Cell key={i} fill={d.avgPnl >= 0 ? "#06b6d4" : "#ef4444"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
