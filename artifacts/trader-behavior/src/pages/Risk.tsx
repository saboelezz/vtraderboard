import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, Shield, TrendingDown, BarChart2, Target, Activity } from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell,
} from "recharts";
import { useI18n } from "@/lib/i18n";
import TimeRangePicker, { useTimeRange, buildRangeQuery } from "@/components/TimeRangePicker";

interface RiskData {
  period: string;
  maxDrawdown: number;
  sharpeRatio: number;
  sortinoRatio: number;
  var95: number;
  cvar95: number;
  avgReturn: number;
  stdDev: number;
  dailySharpe: number;
  maxConsecutiveLosses: number;
  concentrationRisk: number;
  concentration: { asset: string; pnl: number; count: number; pct: number }[];
  correlationMatrix: { asset1: string; asset2: string; correlation: number }[];
  drawdownCurve: { trade: number; drawdown: number; cumPnl: number }[];
  totalTrades: number;
}

const PIE_COLORS = ["#06b6d4", "#8b5cf6", "#f59e0b", "#ef4444", "#22c55e", "#ec4899", "#6366f1", "#14b8a6"];

export default function Risk() {
  const { t } = useI18n();
  const [timeRange, setTimeRange] = useTimeRange("30d");
  const rangeParams = buildRangeQuery(timeRange);

  const { data, isLoading, isError } = useQuery<RiskData>({
    queryKey: ["risk", rangeParams],
    queryFn: async () => { const r = await fetch(`/api/tba/risk?${rangeParams}`); if (!r.ok) throw new Error("Failed to fetch risk data"); return r.json(); },
  });

  const metricCard = (label: string, value: string | number, icon: React.ReactNode, color: string) => (
    <div className="card p-4 space-y-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("risk.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("risk.subtitle")}</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("risk.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("risk.subtitle")}</p>
        </div>
        <div className="card p-8 flex items-center justify-center min-h-[300px]">
          <p className="text-destructive">Failed to load risk data. Please try again later.</p>
        </div>
      </div>
    );
  }

  if (!data || data.totalTrades === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("risk.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("risk.subtitle")}</p>
        </div>
        <div className="card p-8 flex items-center justify-center min-h-[400px]">
          <div className="text-center space-y-2">
            <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto" />
            <p className="text-muted-foreground">{t("risk.noData")}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("risk.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("risk.subtitle")}</p>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["7d", "30d", "3m", "1y", "all"]}
          compact
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {metricCard(t("risk.maxDrawdown"), `${data.maxDrawdown.toFixed(1)}%`, <TrendingDown className="h-3.5 w-3.5" />, "text-rose-400")}
        {metricCard(t("risk.sharpe"), data.sharpeRatio.toFixed(3), <Activity className="h-3.5 w-3.5" />, data.sharpeRatio > 0 ? "text-cyan-400" : "text-rose-400")}
        {metricCard(t("risk.sortino"), data.sortinoRatio.toFixed(3), <Shield className="h-3.5 w-3.5" />, data.sortinoRatio > 0 ? "text-cyan-400" : "text-rose-400")}
        {metricCard(t("risk.var95"), `${data.var95.toFixed(2)}`, <Target className="h-3.5 w-3.5" />, "text-amber-400")}
        {metricCard(t("risk.cvar95"), `${data.cvar95.toFixed(2)}`, <Target className="h-3.5 w-3.5" />, "text-amber-400")}
        {metricCard(t("risk.dailySharpe"), data.dailySharpe.toFixed(3), <BarChart2 className="h-3.5 w-3.5" />, data.dailySharpe > 0 ? "text-cyan-400" : "text-rose-400")}
        {metricCard(t("risk.stdDev"), data.stdDev.toFixed(2), <Activity className="h-3.5 w-3.5" />, "text-muted-foreground")}
        {metricCard(t("risk.maxConsecLosses"), data.maxConsecutiveLosses, <AlertCircle className="h-3.5 w-3.5" />, data.maxConsecutiveLosses >= 5 ? "text-rose-400" : "text-foreground")}
      </div>

      {data.drawdownCurve.length > 0 && (
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold">{t("risk.drawdownCurve")}</h2>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={data.drawdownCurve}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="trade" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tickFormatter={v => `${v.toFixed(0)}%`} tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <Tooltip
                contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                formatter={(v: number) => [`${v.toFixed(2)}%`, "Drawdown"]}
              />
              <Area type="monotone" dataKey="drawdown" stroke="#ef4444" fill="rgba(239,68,68,0.15)" strokeWidth={1.5} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {data.correlationMatrix && data.correlationMatrix.length > 0 && (
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold">{t("risk.correlation")}</h2>
          <p className="text-xs text-muted-foreground">{t("risk.correlationDesc")}</p>
          <div className="space-y-2">
            {data.correlationMatrix.slice(0, 10).map((c, i) => {
              const absCorr = Math.abs(c.correlation);
              const corrColor = c.correlation > 0.5 ? "text-rose-400" : c.correlation < -0.3 ? "text-cyan-400" : "text-muted-foreground";
              const barColor = c.correlation > 0 ? "bg-rose-500/40" : "bg-cyan-500/40";
              return (
                <div key={i} className="flex items-center gap-3">
                  <span className="text-xs font-medium w-32 truncate">{c.asset1} / {c.asset2}</span>
                  <div className="flex-1 bg-muted rounded-full h-2">
                    <div className={`h-2 rounded-full ${barColor}`} style={{ width: `${absCorr * 100}%` }} />
                  </div>
                  <span className={`text-xs font-bold w-14 text-right ${corrColor}`}>{c.correlation.toFixed(3)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {data.concentration.length > 0 && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="card p-5 space-y-3">
            <h2 className="text-sm font-semibold">{t("risk.concentration")}</h2>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={data.concentration.slice(0, 8)}
                  dataKey="count"
                  nameKey="asset"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label={({ name, pct }) => `${name} ${pct.toFixed(0)}%`}
                  labelLine={false}
                  fontSize={10}
                >
                  {data.concentration.slice(0, 8).map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="card p-5 space-y-3">
            <h2 className="text-sm font-semibold">{t("risk.topAssetExposure")}</h2>
            <div className="space-y-2">
              {data.concentration.slice(0, 8).map((c, i) => (
                <div key={c.asset} className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                  <span className="text-sm font-medium flex-1">{c.asset}</span>
                  <span className="text-xs text-muted-foreground">{c.count} trades</span>
                  <span className="text-xs font-medium w-14 text-right">{c.pct.toFixed(1)}%</span>
                  <span className={`text-xs font-medium w-20 text-right ${c.pnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                    {c.pnl >= 0 ? "+" : ""}{c.pnl.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
