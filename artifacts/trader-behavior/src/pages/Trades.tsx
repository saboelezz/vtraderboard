import { useState, useMemo, useCallback, useEffect } from "react";
import { format } from "date-fns";
import { Search, SlidersHorizontal, X, ChevronDown, ChevronUp, BarChart3, MessageSquareText } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import TimeRangePicker, { useTimeRange } from "@/components/TimeRangePicker";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";
import { useI18n } from "@/lib/i18n";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface TradeItem {
  id: number;
  timestamp: string;
  exchange: string;
  instrumentType: string;
  asset: string;
  symbol: string;
  direction: string;
  positionSize: number;
  entryPrice: number;
  exitPrice: number | null;
  fees: number;
  realizedPnl: number | null;
  leverage: number;
  isOpen: boolean;
  durationMinutes: number | null;
  tags: string[];
  remarks: string | null;
  fundingRate: number | null;
  marginUsed: number | null;
  expiry: string | null;
  strikePrice: number | null;
  optionType: string | null;
}

interface TradesResponse {
  trades: TradeItem[];
  total: number;
  page: number;
  limit: number;
}

interface NarrativeResponse {
  narrative: string;
  stats: {
    totalTrades: number;
    closedTrades: number;
    openTrades: number;
    winners: number;
    losers: number;
    totalPnl: number;
    totalFees: number;
    netPnl: number;
    winRate: number;
    avgLeverage: number;
  } | null;
}

interface Filters {
  asset: string;
  exchange: string;
  direction: string;
  instrumentType: string;
  leverageMin: string;
  leverageMax: string;
  pnlMin: string;
  pnlMax: string;
  dateFrom: string;
  dateTo: string;
  tags: string;
}

const defaultFilters: Filters = {
  asset: "", exchange: "", direction: "", instrumentType: "",
  leverageMin: "", leverageMax: "", pnlMin: "", pnlMax: "",
  dateFrom: "", dateTo: "", tags: "",
};

function formatDuration(minutes: number | null, isOpen: boolean, tOpen: string): string {
  if (isOpen) return tOpen;
  if (minutes == null) return "-";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  return h > 0 ? `${d}d ${h}h` : `${d}d`;
}

function buildQueryString(filters: Filters, page: number, limit: number): string {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("limit", String(limit));
  if (filters.asset) params.set("asset", filters.asset);
  if (filters.exchange && filters.exchange !== "all") params.set("exchange", filters.exchange);
  if (filters.direction && filters.direction !== "all") params.set("direction", filters.direction);
  if (filters.instrumentType && filters.instrumentType !== "all") params.set("instrumentType", filters.instrumentType);
  if (filters.leverageMin) params.set("leverageMin", filters.leverageMin);
  if (filters.leverageMax) params.set("leverageMax", filters.leverageMax);
  if (filters.pnlMin) params.set("pnlMin", filters.pnlMin);
  if (filters.pnlMax) params.set("pnlMax", filters.pnlMax);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.tags) params.set("tags", filters.tags);
  return params.toString();
}

function countActiveFilters(filters: Filters): number {
  let count = 0;
  if (filters.asset) count++;
  if (filters.exchange && filters.exchange !== "all") count++;
  if (filters.direction && filters.direction !== "all") count++;
  if (filters.instrumentType && filters.instrumentType !== "all") count++;
  if (filters.leverageMin || filters.leverageMax) count++;
  if (filters.pnlMin || filters.pnlMax) count++;
  if (filters.dateFrom || filters.dateTo) count++;
  if (filters.tags) count++;
  return count;
}

type PivotDimension = "asset" | "direction" | "day" | "leverage" | "duration";

interface PivotLabels {
  bucketLong?: string;
  bucketShort?: string;
  bucketOpen?: string;
  bucketUnknown?: string;
  bucket1x?: string;
  bucket2to5x?: string;
  bucket6to20x?: string;
  bucket20xPlus?: string;
  bucketUnder1h?: string;
  bucket1to24h?: string;
  bucket1dPlus?: string;
}

function pivotData(trades: TradeItem[], dimension: PivotDimension, labels?: PivotLabels) {
  const groups: Record<string, { pnl: number; count: number; wins: number }> = {};

  for (const t of trades) {
    let key: string;
    switch (dimension) {
      case "asset": key = t.asset; break;
      case "direction":
        key = ["buy", "long", "open_long"].includes(t.direction) ? (labels?.bucketLong ?? "Long") : (labels?.bucketShort ?? "Short");
        break;
      case "day":
        key = format(new Date(t.timestamp), "EEE");
        break;
      case "leverage": {
        const lev = t.leverage ?? 1;
        if (lev <= 1) key = labels?.bucket1x ?? "1x";
        else if (lev <= 5) key = labels?.bucket2to5x ?? "2-5x";
        else if (lev <= 20) key = labels?.bucket6to20x ?? "6-20x";
        else key = labels?.bucket20xPlus ?? "20x+";
        break;
      }
      case "duration": {
        const mins = t.durationMinutes;
        if (t.isOpen) key = labels?.bucketOpen ?? "Open";
        else if (mins == null) key = labels?.bucketUnknown ?? "Unknown";
        else if (mins < 60) key = labels?.bucketUnder1h ?? "<1h";
        else if (mins < 1440) key = labels?.bucket1to24h ?? "1-24h";
        else key = labels?.bucket1dPlus ?? "1d+";
        break;
      }
    }
    if (!groups[key]) groups[key] = { pnl: 0, count: 0, wins: 0 };
    groups[key].pnl += t.realizedPnl ?? 0;
    groups[key].count++;
    if ((t.realizedPnl ?? 0) > 0) groups[key].wins++;
  }

  return Object.entries(groups).map(([name, data]) => ({
    name,
    pnl: +data.pnl.toFixed(2),
    count: data.count,
    winRate: data.count > 0 ? +(data.wins / data.count * 100).toFixed(0) : 0,
  }));
}

const COLORS = { positive: "#22c55e", negative: "#ef4444" };

export default function Trades() {
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Filters>({ ...defaultFilters });
  const [showFilters, setShowFilters] = useState(false);
  const [pivotDim, setPivotDim] = useState<PivotDimension>("asset");
  const [timeRange, setTimeRange] = useTimeRange("30d");
  const limit = 20;

  useEffect(() => {
    setFilters(prev => ({ ...prev, dateFrom: timeRange.from, dateTo: timeRange.to }));
    setPage(1);
  }, [timeRange.from, timeRange.to]);

  const updateFilter = useCallback((key: keyof Filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({ ...defaultFilters });
    setPage(1);
  }, []);

  const activeFilterCount = countActiveFilters(filters);

  const qs = buildQueryString(filters, page, limit);

  const { data, isLoading } = useQuery<TradesResponse>({
    queryKey: ["trades-advanced", qs],
    queryFn: async () => {
      const resp = await fetch(`${BASE}/api/trades?${qs}`);
      if (!resp.ok) throw new Error("Failed to fetch trades");
      return resp.json();
    },
  });

  const filterQs = useMemo(() => {
    const params = new URLSearchParams(buildQueryString(filters, 1, 500));
    params.delete("page");
    params.delete("limit");
    return params.toString();
  }, [filters]);

  const { data: narrativeData, isLoading: narrativeLoading } = useQuery<NarrativeResponse>({
    queryKey: ["trades-narrative", filterQs],
    queryFn: async () => {
      const resp = await fetch(`${BASE}/api/trades/narrative?${filterQs}`);
      if (!resp.ok) throw new Error("Failed to fetch narrative");
      return resp.json();
    },
    staleTime: 30000,
  });

  interface AnalyticsItem {
    asset: string;
    direction: string;
    timestamp: string;
    leverage: number;
    realizedPnl: number | null;
    isOpen: boolean;
    durationMinutes: number | null;
  }

  const { data: analyticsData } = useQuery<{ items: AnalyticsItem[]; total: number }>({
    queryKey: ["trades-analytics", filterQs],
    queryFn: async () => {
      const resp = await fetch(`${BASE}/api/trades/analytics?${filterQs}`);
      if (!resp.ok) throw new Error("Failed to fetch analytics");
      return resp.json();
    },
    staleTime: 30000,
  });

  const totalPages = data ? Math.ceil(data.total / limit) : 1;
  const trades = data?.trades ?? [];

  const pivotLabels: PivotLabels = useMemo(() => ({
    bucketLong: t("trades.bucketLong"),
    bucketShort: t("trades.bucketShort"),
    bucketOpen: t("trades.bucketOpen"),
    bucketUnknown: t("trades.bucketUnknown"),
    bucket1x: t("trades.bucket1x"),
    bucket2to5x: t("trades.bucket2to5x"),
    bucket6to20x: t("trades.bucket6to20x"),
    bucket20xPlus: t("trades.bucket20xPlus"),
    bucketUnder1h: t("trades.bucketUnder1h"),
    bucket1to24h: t("trades.bucket1to24h"),
    bucket1dPlus: t("trades.bucket1dPlus"),
  }), [t]);

  const chartData = useMemo(() => {
    const items = analyticsData?.items ?? [];
    if (items.length === 0) return [];
    const adapted = items.map(i => ({
      ...i,
      id: 0, exchange: "", instrumentType: "", symbol: "", positionSize: 0,
      entryPrice: 0, exitPrice: null, fees: 0, remarks: null, fundingRate: null,
      marginUsed: null, expiry: null, strikePrice: null, optionType: null, tags: [],
    } as TradeItem));
    return pivotData(adapted, pivotDim, pivotLabels);
  }, [analyticsData, pivotDim, pivotLabels]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("trades.title")}</h1>
          <p className="text-muted-foreground">{t("trades.subtitle")}</p>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["7d", "30d", "3m", "6m", "1y", "all"]}
          compact
        />
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row gap-4 items-end md:items-center">
            <div className="flex-1 w-full space-y-1.5">
              <label className="text-sm font-medium">{t("trades.asset")}</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t("trades.searchAsset")}
                  className="pl-9"
                  value={filters.asset}
                  onChange={(e) => updateFilter("asset", e.target.value)}
                />
              </div>
            </div>

            <div className="w-full md:w-48 space-y-1.5">
              <label className="text-sm font-medium">{t("trades.exchange")}</label>
              <Select value={filters.exchange} onValueChange={(v) => updateFilter("exchange", v)}>
                <SelectTrigger>
                  <SelectValue placeholder={t("trades.allExchanges")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("trades.allExchanges")}</SelectItem>
                  <SelectItem value="binance">Binance</SelectItem>
                  <SelectItem value="bybit">Bybit</SelectItem>
                  <SelectItem value="okx">OKX</SelectItem>
                  <SelectItem value="manual">Manual</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end gap-2">
              <Button
                variant={showFilters ? "secondary" : "outline"}
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
                className="gap-1.5"
              >
                <SlidersHorizontal className="h-4 w-4" />
                {showFilters ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {activeFilterCount > 0 && (
                  <Badge variant="default" className="ml-1 text-[10px] px-1.5 py-0">
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
              {activeFilterCount > 0 && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1 text-muted-foreground">
                  <X className="h-3 w-3" />
                  {t("trades.clearFilters")}
                </Button>
              )}
            </div>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-border">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t("trades.direction")}</label>
                <Select value={filters.direction} onValueChange={(v) => updateFilter("direction", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("trades.allDirections")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("trades.allDirections")}</SelectItem>
                    <SelectItem value="long">{t("trades.long")}</SelectItem>
                    <SelectItem value="short">{t("trades.short")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t("trades.instrumentType")}</label>
                <Select value={filters.instrumentType} onValueChange={(v) => updateFilter("instrumentType", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("trades.allTypes")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("trades.allTypes")}</SelectItem>
                    <SelectItem value="spot">{t("trades.spot")}</SelectItem>
                    <SelectItem value="futures">{t("trades.futures")}</SelectItem>
                    <SelectItem value="options">{t("trades.options")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t("trades.leverageRange")}</label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    placeholder={t("trades.leverageMin")}
                    value={filters.leverageMin}
                    onChange={(e) => updateFilter("leverageMin", e.target.value)}
                    className="w-full"
                    min={1}
                  />
                  <Input
                    type="number"
                    placeholder={t("trades.leverageMax")}
                    value={filters.leverageMax}
                    onChange={(e) => updateFilter("leverageMax", e.target.value)}
                    className="w-full"
                    min={1}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t("trades.pnlRange")}</label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    placeholder={t("trades.pnlMin")}
                    value={filters.pnlMin}
                    onChange={(e) => updateFilter("pnlMin", e.target.value)}
                    className="w-full"
                  />
                  <Input
                    type="number"
                    placeholder={t("trades.pnlMax")}
                    value={filters.pnlMax}
                    onChange={(e) => updateFilter("pnlMax", e.target.value)}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t("trades.dateFrom")}</label>
                <Input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => updateFilter("dateFrom", e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t("trades.dateTo")}</label>
                <Input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => updateFilter("dateTo", e.target.value)}
                />
              </div>

              <div className="space-y-1.5 lg:col-span-2">
                <label className="text-sm font-medium">{t("trades.tags")}</label>
                <Input
                  placeholder={t("trades.tagsPlaceholder")}
                  value={filters.tags}
                  onChange={(e) => updateFilter("tags", e.target.value)}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquareText className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-sm">{t("trades.narrativeTitle")}</h3>
            </div>
            {narrativeLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ) : (
              <div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {narrativeData?.narrative ?? t("trades.noResults")}
                </p>
                {narrativeData?.stats && (
                  <div className="flex flex-wrap gap-3 mt-3">
                    <StatBadge label={t("trades.statNetPnl")} value={`${narrativeData.stats.netPnl >= 0 ? "+" : ""}$${narrativeData.stats.netPnl.toFixed(2)}`} positive={narrativeData.stats.netPnl >= 0} />
                    <StatBadge label={t("trades.statWinRate")} value={`${narrativeData.stats.winRate.toFixed(0)}%`} positive={narrativeData.stats.winRate >= 50} />
                    <StatBadge label={t("trades.statTrades")} value={String(narrativeData.stats.totalTrades)} />
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-sm">{t("trades.pivotChart")}</h3>
              </div>
              <Select value={pivotDim} onValueChange={(v) => setPivotDim(v as PivotDimension)}>
                <SelectTrigger className="w-[140px] h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asset">{t("trades.pivotAsset")}</SelectItem>
                  <SelectItem value="direction">{t("trades.pivotDirection")}</SelectItem>
                  <SelectItem value="day">{t("trades.pivotDay")}</SelectItem>
                  <SelectItem value="leverage">{t("trades.pivotLeverage")}</SelectItem>
                  <SelectItem value="duration">{t("trades.pivotDuration")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {chartData.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">
                {t("trades.noResults")}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }}
                    formatter={(value: number) => [`$${value.toFixed(2)}`, t("trades.chartPnl")]}
                  />
                  <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={index} fill={entry.pnl >= 0 ? COLORS.positive : COLORS.negative} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("trades.date")}</TableHead>
                  <TableHead>{t("trades.symbol")}</TableHead>
                  <TableHead>{t("trades.exchange")}</TableHead>
                  <TableHead>{t("trades.direction")}</TableHead>
                  <TableHead>{t("trades.instrumentType")}</TableHead>
                  <TableHead>{t("trades.size")}</TableHead>
                  <TableHead>{t("trades.entryExit")}</TableHead>
                  <TableHead>{t("trades.leverage")}</TableHead>
                  <TableHead>{t("trades.pnl")}</TableHead>
                  <TableHead>{t("trades.fees")}</TableHead>
                  <TableHead>{t("trades.duration")}</TableHead>
                  <TableHead>{t("trades.tags")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={12} className="py-4"><Skeleton className="h-6 w-full" /></TableCell>
                    </TableRow>
                  ))
                ) : trades.length > 0 ? (
                  trades.map((trade) => (
                    <TableRow key={trade.id}>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {format(new Date(trade.timestamp), "MMM d, yyyy HH:mm")}
                      </TableCell>
                      <TableCell className="font-medium">{trade.symbol}</TableCell>
                      <TableCell className="capitalize text-muted-foreground text-sm">{trade.exchange}</TableCell>
                      <TableCell>
                        <Badge variant={["buy", "long", "open_long"].includes(trade.direction) ? "default" : "destructive"} className="uppercase text-[10px]">
                          {trade.direction.replace("_", " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="capitalize text-muted-foreground text-xs">{trade.instrumentType}</TableCell>
                      <TableCell className="tabular-nums">{trade.positionSize}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{trade.entryPrice}</div>
                        {trade.exitPrice && <div className="text-muted-foreground">{trade.exitPrice}</div>}
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const lev = trade.leverage ?? 1;
                          const color = lev <= 1 ? "text-muted-foreground" : lev <= 5 ? "text-emerald-500" : lev <= 20 ? "text-amber-500" : "text-red-500";
                          return <span className={`font-medium ${color}`}>{lev}x</span>;
                        })()}
                      </TableCell>
                      <TableCell>
                        {trade.realizedPnl != null ? (
                          <span className={`font-medium ${trade.realizedPnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                            ${trade.realizedPnl.toFixed(2)}
                          </span>
                        ) : "-"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">${trade.fees.toFixed(2)}</TableCell>
                      <TableCell className="text-sm">
                        {trade.isOpen ? (
                          <Badge variant="outline" className="text-[10px]">{t("trades.open")}</Badge>
                        ) : (
                          <span className="text-muted-foreground">{formatDuration(trade.durationMinutes, false, t("trades.open"))}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {trade.tags.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {trade.tags.slice(0, 3).map((tag) => (
                              <Badge key={tag} variant="secondary" className="text-[10px]">{tag}</Badge>
                            ))}
                            {trade.tags.length > 3 && (
                              <Badge variant="secondary" className="text-[10px]">+{trade.tags.length - 3}</Badge>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground text-xs">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-12 text-muted-foreground">
                      {t("trades.noResults")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="p-4 border-t border-border">
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                      {t("trades.previous")}
                    </Button>
                  </PaginationItem>
                  <PaginationItem className="px-4 text-sm text-muted-foreground">
                    {page} / {totalPages}
                  </PaginationItem>
                  <PaginationItem>
                    <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                      {t("trades.next")}
                    </Button>
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatBadge({ label, value, positive }: { label: string; value: string; positive?: boolean }) {
  return (
    <div className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium border ${positive === true ? "border-green-500/30 bg-green-500/10 text-green-600 dark:text-green-400" : positive === false ? "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400" : "border-border bg-muted text-muted-foreground"}`}>
      <span className="opacity-70">{label}</span>
      <span>{value}</span>
    </div>
  );
}
