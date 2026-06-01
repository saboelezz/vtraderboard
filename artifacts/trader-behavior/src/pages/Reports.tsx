import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, Printer, FileText, TrendingUp, TrendingDown, Calendar, FileDown } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell,
} from "recharts";
import { useI18n } from "@/lib/i18n";
import TimeRangePicker, { useTimeRange } from "@/components/TimeRangePicker";

interface ReportData {
  from: string;
  to: string;
  totalTrades: number;
  totalPnl: number;
  totalFees: number;
  winRate: number;
  avgWinner: number;
  avgLoser: number;
  tradingDays: number;
  bestDay: number;
  worstDay: number;
  byAsset: { asset: string; tradeCount: number; pnl: number; winRate: number }[];
  dailyData: { date: string; tradeCount: number; pnl: number }[];
  csv: string;
}

function defaultFrom() {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().split("T")[0];
}
function defaultTo() {
  return new Date().toISOString().split("T")[0];
}

export default function Reports() {
  const { t } = useI18n();
  const [timeRange, setTimeRange] = useTimeRange("30d");
  const [queryRange, setQueryRange] = useState({ from: timeRange.from, to: timeRange.to });

  useEffect(() => {
    setQueryRange({ from: timeRange.from, to: timeRange.to });
  }, [timeRange.from, timeRange.to]);

  const { data, isLoading, isError } = useQuery<ReportData>({
    queryKey: ["reports", queryRange.from, queryRange.to],
    queryFn: async () => { const r = await fetch(`/api/tba/reports/summary?from=${queryRange.from}&to=${queryRange.to}`); if (!r.ok) throw new Error("Failed to fetch report"); return r.json(); },
  });

  const handleExportCsv = () => {
    if (!data?.csv) return;
    const blob = new Blob([data.csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trades_${data.from}_${data.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => window.print();

  const handleExportPdf = () => {
    if (!data) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const esc = (s: string | number): string =>
      String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    const rows = data.byAsset.map(a =>
      `<tr><td style="padding:6px 12px;border-bottom:1px solid #333">${esc(a.asset)}</td>
       <td style="padding:6px 12px;border-bottom:1px solid #333;text-align:right">${esc(a.tradeCount)}</td>
       <td style="padding:6px 12px;border-bottom:1px solid #333;text-align:right">${esc(a.winRate)}%</td>
       <td style="padding:6px 12px;border-bottom:1px solid #333;text-align:right;color:${a.pnl >= 0 ? '#06b6d4' : '#ef4444'}">${a.pnl >= 0 ? '+' : ''}${esc(a.pnl.toFixed(2))}</td></tr>`
    ).join("");

    printWindow.document.write(`<!DOCTYPE html><html><head><title>Trading Report ${esc(data.from)} - ${esc(data.to)}</title>
      <style>body{font-family:system-ui,sans-serif;background:#111;color:#e5e5e5;padding:40px;max-width:800px;margin:0 auto}
      h1{font-size:24px;margin-bottom:4px}h2{font-size:16px;margin-top:24px}
      .subtitle{color:#888;font-size:14px;margin-bottom:24px}
      .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:16px 0}
      .metric{background:#1a1a1a;padding:12px;border-radius:8px}
      .metric .label{font-size:11px;color:#888;margin-bottom:4px}.metric .value{font-size:20px;font-weight:bold}
      table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px}
      th{text-align:left;padding:8px 12px;border-bottom:2px solid #333;font-size:11px;color:#888}
      .pos{color:#06b6d4}.neg{color:#ef4444}
      @media print{body{background:white;color:black}.metric{background:#f5f5f5}th{border-bottom-color:#ccc}td{border-bottom-color:#eee!important}.pos{color:#0891b2}.neg{color:#dc2626}}</style>
    </head><body>
      <h1>Trading Report</h1>
      <p class="subtitle">${esc(data.from)} — ${esc(data.to)}</p>
      <div class="grid">
        <div class="metric"><div class="label">Total P&amp;L</div><div class="value ${data.totalPnl >= 0 ? 'pos' : 'neg'}">${data.totalPnl >= 0 ? '+' : ''}${esc(data.totalPnl.toFixed(2))}</div></div>
        <div class="metric"><div class="label">Total Fees</div><div class="value">${esc(data.totalFees.toFixed(2))}</div></div>
        <div class="metric"><div class="label">Win Rate</div><div class="value">${esc(data.winRate)}%</div></div>
        <div class="metric"><div class="label">Trading Days</div><div class="value">${esc(data.tradingDays)}</div></div>
        <div class="metric"><div class="label">Avg Winner</div><div class="value pos">+${esc(data.avgWinner.toFixed(2))}</div></div>
        <div class="metric"><div class="label">Avg Loser</div><div class="value neg">-${esc(data.avgLoser.toFixed(2))}</div></div>
        <div class="metric"><div class="label">Best Day</div><div class="value pos">+${esc(data.bestDay.toFixed(2))}</div></div>
        <div class="metric"><div class="label">Worst Day</div><div class="value neg">${esc(data.worstDay.toFixed(2))}</div></div>
      </div>
      <h2>Performance by Asset</h2>
      <table><thead><tr><th>Asset</th><th style="text-align:right">Trades</th><th style="text-align:right">Win Rate</th><th style="text-align:right">P&L</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <p style="margin-top:24px;font-size:11px;color:#888">Generated by TraderBoard · Total Trades: ${esc(data.totalTrades)}</p>
    </body></html>`);
    printWindow.document.close();
    setTimeout(() => { printWindow.print(); }, 500);
  };

  const metricCard = (label: string, value: string, icon: React.ReactNode, color: string) => (
    <div className="card p-4 space-y-1.5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
    </div>
  );

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("reports.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("reports.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          {data && (
            <>
              <button onClick={handleExportCsv} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-muted/50 text-sm font-medium hover:bg-muted transition-colors">
                <Download className="h-3.5 w-3.5" /> {t("reports.exportCsv")}
              </button>
              <button onClick={handleExportPdf} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-muted/50 text-sm font-medium hover:bg-muted transition-colors">
                <FileDown className="h-3.5 w-3.5" /> {t("reports.exportPdf")}
              </button>
              <button onClick={handlePrint} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-muted/50 text-sm font-medium hover:bg-muted transition-colors">
                <Printer className="h-3.5 w-3.5" /> {t("reports.print")}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="print:hidden card p-4">
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["7d", "30d", "3m", "6m", "1y", "ytd", "all"]}
        />
      </div>

      {isLoading && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
      )}

      {isError && (
        <div className="card p-8 flex items-center justify-center min-h-[300px]">
          <p className="text-destructive">Failed to load report. Please try again later.</p>
        </div>
      )}

      {data && data.totalTrades > 0 && (
        <>
          <div className="print:block hidden text-center mb-4">
            <h1 className="text-2xl font-bold">Trading Report</h1>
            <p className="text-sm text-muted-foreground">{data.from} — {data.to}</p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {metricCard(t("reports.totalPnl"), `${data.totalPnl >= 0 ? "+" : ""}${data.totalPnl.toFixed(2)}`, <TrendingUp className="h-3.5 w-3.5" />, data.totalPnl >= 0 ? "text-cyan-400" : "text-rose-400")}
            {metricCard(t("reports.totalFees"), data.totalFees.toFixed(2), <FileText className="h-3.5 w-3.5" />, "text-amber-400")}
            {metricCard(t("reports.winRate"), `${data.winRate}%`, <TrendingUp className="h-3.5 w-3.5" />, data.winRate >= 50 ? "text-cyan-400" : "text-rose-400")}
            {metricCard(t("reports.tradingDays"), `${data.tradingDays}`, <Calendar className="h-3.5 w-3.5" />, "text-foreground")}
            {metricCard(t("reports.avgWinner"), `+${data.avgWinner.toFixed(2)}`, <TrendingUp className="h-3.5 w-3.5" />, "text-cyan-400")}
            {metricCard(t("reports.avgLoser"), `-${data.avgLoser.toFixed(2)}`, <TrendingDown className="h-3.5 w-3.5" />, "text-rose-400")}
            {metricCard(t("reports.bestDay"), `+${data.bestDay.toFixed(2)}`, <TrendingUp className="h-3.5 w-3.5" />, "text-cyan-400")}
            {metricCard(t("reports.worstDay"), `${data.worstDay.toFixed(2)}`, <TrendingDown className="h-3.5 w-3.5" />, "text-rose-400")}
          </div>

          {data.dailyData.length > 0 && (
            <div className="card p-5 space-y-3">
              <h2 className="text-sm font-semibold">{t("reports.dailyBreakdown")}</h2>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tick={{ fontSize: 9 }} stroke="hsl(var(--muted-foreground))" />
                  <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: number) => [`${v >= 0 ? "+" : ""}${v.toFixed(2)}`, "P&L"]}
                  />
                  <Bar dataKey="pnl" radius={[3, 3, 0, 0]}>
                    {data.dailyData.map((d, i) => (
                      <Cell key={i} fill={d.pnl >= 0 ? "#06b6d4" : "#ef4444"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {data.byAsset.length > 0 && (
            <div className="card p-5 space-y-3">
              <h2 className="text-sm font-semibold">{t("reports.byAsset")}</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="text-left py-2 px-3">Asset</th>
                      <th className="text-right py-2 px-3">Trades</th>
                      <th className="text-right py-2 px-3">Win Rate</th>
                      <th className="text-right py-2 px-3">P&L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byAsset.map(a => (
                      <tr key={a.asset} className="border-b border-border/50 hover:bg-muted/30">
                        <td className="py-2 px-3 font-medium">{a.asset}</td>
                        <td className="text-right py-2 px-3 text-muted-foreground">{a.tradeCount}</td>
                        <td className="text-right py-2 px-3">{a.winRate}%</td>
                        <td className={`text-right py-2 px-3 font-medium ${a.pnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                          {a.pnl >= 0 ? "+" : ""}{a.pnl.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {data && data.totalTrades === 0 && (
        <div className="card p-8 flex items-center justify-center min-h-[200px]">
          <p className="text-muted-foreground">{t("reports.noData")}</p>
        </div>
      )}
    </div>
  );
}
