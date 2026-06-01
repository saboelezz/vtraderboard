import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, Bitcoin, TrendingUp, TrendingDown, Activity, Globe, Fuel, BarChart2, CalendarDays } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import TimeRangePicker, { useTimeRange } from "@/components/TimeRangePicker";

interface MacroEvent {
  date: string;
  event: string;
  impact: "high" | "medium" | "low";
}

interface FundamentalsData {
  overview: {
    totalMarketCap: number;
    totalVolume24h: number;
    marketCapChange24h: number;
    activeCryptos: number;
    btcDominance: number;
    ethDominance: number;
  };
  btc: { price: number; change24h: number; marketCap: number };
  eth: { price: number; change24h: number };
  gas: { safe: number | null; standard: number | null; fast: number | null };
  macroEvents: MacroEvent[];
  fetchedAt: string;
}

function formatLargeNumber(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  return `$${n.toFixed(0)}`;
}

export default function Fundamentals() {
  const { t } = useI18n();
  const [timeRange, setTimeRange] = useTimeRange("30d");
  const { data, isLoading, isError } = useQuery<FundamentalsData>({
    queryKey: ["fundamentals"],
    queryFn: async () => { const r = await fetch("/api/tba/fundamentals"); if (!r.ok) throw new Error("Failed to fetch fundamentals"); return r.json(); },
    refetchInterval: 60 * 1000,
  });

  const filteredMacroEvents = useMemo(() => {
    if (!data?.macroEvents) return [];
    return data.macroEvents.filter(e => e.date >= timeRange.from && e.date <= timeRange.to);
  }, [data?.macroEvents, timeRange.from, timeRange.to]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("fundamentals.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("fundamentals.subtitle")}</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("fundamentals.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("fundamentals.subtitle")}</p>
        </div>
        <div className="card p-8 flex items-center justify-center min-h-[300px]">
          <p className="text-destructive">Failed to load market data. Please try again later.</p>
        </div>
      </div>
    );
  }

  if (!data || !data.overview) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("fundamentals.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("fundamentals.subtitle")}</p>
        </div>
        <div className="card p-8 flex items-center justify-center min-h-[400px]">
          <div className="text-center space-y-2">
            <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto" />
            <p className="text-muted-foreground">{t("fundamentals.noData")}</p>
          </div>
        </div>
      </div>
    );
  }

  const changeColor = (v: number) => v >= 0 ? "text-cyan-400" : "text-rose-400";
  const changeIcon = (v: number) => v >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("fundamentals.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("fundamentals.subtitle")}</p>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["7d", "30d", "3m", "6m", "1y"]}
          compact
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <div className="card p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Globe className="h-3.5 w-3.5" />
            {t("fundamentals.totalMarketCap")}
          </div>
          <p className="text-2xl font-bold">{formatLargeNumber(data.overview.totalMarketCap)}</p>
          <div className={`flex items-center gap-1 text-xs ${changeColor(data.overview.marketCapChange24h)}`}>
            {changeIcon(data.overview.marketCapChange24h)}
            {data.overview.marketCapChange24h >= 0 ? "+" : ""}{data.overview.marketCapChange24h}%
          </div>
        </div>

        <div className="card p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <BarChart2 className="h-3.5 w-3.5" />
            {t("fundamentals.volume24h")}
          </div>
          <p className="text-2xl font-bold">{formatLargeNumber(data.overview.totalVolume24h)}</p>
        </div>

        <div className="card p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Activity className="h-3.5 w-3.5" />
            {t("fundamentals.activeCryptos")}
          </div>
          <p className="text-2xl font-bold">{data.overview.activeCryptos.toLocaleString()}</p>
        </div>

        <div className="card p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Bitcoin className="h-3.5 w-3.5" />
            {t("fundamentals.btcDominance")}
          </div>
          <p className="text-2xl font-bold">{data.overview.btcDominance}%</p>
          <div className="w-full bg-muted rounded-full h-2">
            <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${Math.min(100, data.overview.btcDominance)}%` }} />
          </div>
        </div>

        <div className="card p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Activity className="h-3.5 w-3.5" />
            {t("fundamentals.ethDominance")}
          </div>
          <p className="text-2xl font-bold">{data.overview.ethDominance}%</p>
          <div className="w-full bg-muted rounded-full h-2">
            <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${Math.min(100, data.overview.ethDominance)}%` }} />
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold">{t("fundamentals.btcPrice")}</h2>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold">${data.btc.price.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
            <span className={`flex items-center gap-1 text-sm font-medium ${changeColor(data.btc.change24h)}`}>
              {changeIcon(data.btc.change24h)}
              {data.btc.change24h >= 0 ? "+" : ""}{data.btc.change24h}%
            </span>
          </div>
          <p className="text-xs text-muted-foreground">Market Cap: {formatLargeNumber(data.btc.marketCap)}</p>
        </div>

        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold">{t("fundamentals.ethPrice")}</h2>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold">${data.eth.price.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
            <span className={`flex items-center gap-1 text-sm font-medium ${changeColor(data.eth.change24h)}`}>
              {changeIcon(data.eth.change24h)}
              {data.eth.change24h >= 0 ? "+" : ""}{data.eth.change24h}%
            </span>
          </div>
        </div>
      </div>

      {filteredMacroEvents.length > 0 && (
        <div className="card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">{t("fundamentals.macroCalendar")}</h2>
          </div>
          <div className="space-y-2">
            {filteredMacroEvents.map((ev, i) => {
              const impactColors = {
                high: "bg-rose-500/10 text-rose-400 border-rose-500/20",
                medium: "bg-amber-500/10 text-amber-400 border-amber-500/20",
                low: "bg-muted text-muted-foreground border-border",
              };
              const daysAway = Math.ceil((new Date(ev.date).getTime() - Date.now()) / 86400000);
              return (
                <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg bg-muted/30">
                  <div className="text-center min-w-[50px]">
                    <p className="text-xs font-bold">{new Date(ev.date + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</p>
                    <p className="text-[10px] text-muted-foreground">{daysAway <= 0 ? "Today" : `${daysAway}d`}</p>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{ev.event}</p>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded border font-medium ${impactColors[ev.impact]}`}>
                    {ev.impact.toUpperCase()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(data.gas.safe !== null || data.gas.standard !== null || data.gas.fast !== null) && (
        <div className="card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Fuel className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">{t("fundamentals.gasTracker")}</h2>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {data.gas.safe !== null && (
              <div className="text-center p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <p className="text-xs text-muted-foreground mb-1">{t("fundamentals.gasSafe")}</p>
                <p className="text-xl font-bold text-emerald-400">{data.gas.safe}</p>
                <p className="text-[10px] text-muted-foreground">{t("fundamentals.gwei")}</p>
              </div>
            )}
            {data.gas.standard !== null && (
              <div className="text-center p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <p className="text-xs text-muted-foreground mb-1">{t("fundamentals.gasStandard")}</p>
                <p className="text-xl font-bold text-amber-400">{data.gas.standard}</p>
                <p className="text-[10px] text-muted-foreground">{t("fundamentals.gwei")}</p>
              </div>
            )}
            {data.gas.fast !== null && (
              <div className="text-center p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
                <p className="text-xs text-muted-foreground mb-1">{t("fundamentals.gasFast")}</p>
                <p className="text-xl font-bold text-rose-400">{data.gas.fast}</p>
                <p className="text-[10px] text-muted-foreground">{t("fundamentals.gwei")}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
