import { useState } from "react";

const DOMAIN = "8101d2ff-e3e7-489d-9dff-ea4c23254c4a-00-3b51649w14q0s.sisko.replit.dev";

// Generate a full year of mock data
function generateYearData() {
  const days: { date: string; score: number | null; pnl: number | null; trades: number }[] = [];
  const start = new Date("2025-05-03");
  for (let i = 0; i < 365; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const hasData = Math.random() > 0.55;
    days.push({
      date: iso,
      score: hasData ? Math.floor(30 + Math.random() * 70) : null,
      pnl: hasData ? (Math.random() > 0.45 ? Math.random() * 600 - 50 : -(Math.random() * 400)) : null,
      trades: hasData ? Math.floor(1 + Math.random() * 14) : 0,
    });
  }
  return days;
}

const YEAR_DATA = generateYearData();

function scoreColor(score: number | null) {
  if (score === null) return "bg-zinc-800";
  if (score >= 75) return "bg-cyan-500";
  if (score >= 55) return "bg-amber-400";
  return "bg-rose-500";
}

function scoreOpacity(score: number | null) {
  if (score === null) return "opacity-20";
  const norm = (score - 30) / 70;
  if (norm > 0.75) return "opacity-100";
  if (norm > 0.5) return "opacity-75";
  if (norm > 0.25) return "opacity-50";
  return "opacity-40";
}

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DAYS_SHORT = ["","M","","W","","F",""];

export function HeatmapVariant() {
  const [hovered, setHovered] = useState<typeof YEAR_DATA[0] | null>(null);
  const [tooltip, setTooltip] = useState({ x: 0, y: 0 });

  // Group into weeks (Sunday-first columns)
  const firstDay = new Date(YEAR_DATA[0].date);
  const startOffset = firstDay.getDay(); // 0=Sun
  const padded = [...Array(startOffset).fill(null), ...YEAR_DATA];
  const weeks: (typeof YEAR_DATA[0] | null)[][] = [];
  for (let i = 0; i < padded.length; i += 7) {
    weeks.push(padded.slice(i, i + 7) as (typeof YEAR_DATA[0] | null)[]);
  }

  // Month label positions
  const monthLabels: { label: string; col: number }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const first = week.find(d => d !== null);
    if (!first) return;
    const m = new Date(first.date).getMonth();
    if (m !== lastMonth) { monthLabels.push({ label: MONTHS[m], col: wi }); lastMonth = m; }
  });

  const totalDays = YEAR_DATA.filter(d => d.score !== null).length;
  const avgScore = Math.round(YEAR_DATA.filter(d => d.score !== null).reduce((s, d) => s + (d.score ?? 0), 0) / (totalDays || 1));
  const disciplinedDays = YEAR_DATA.filter(d => d.score !== null && d.score >= 75).length;
  const reactiveDays = YEAR_DATA.filter(d => d.score !== null && d.score < 55).length;
  const totalPnl = YEAR_DATA.reduce((s, d) => s + (d.pnl ?? 0), 0);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col p-8 font-mono select-none">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="text-xs text-zinc-500 uppercase tracking-widest mb-1">Trader Behavior</div>
          <div className="text-2xl font-bold tracking-tight">Trading Year 2025–2026</div>
        </div>
        <div className="flex gap-6 text-right">
          <div>
            <div className="text-xs text-zinc-500 uppercase tracking-widest">Net P&L</div>
            <div className={`text-xl font-bold ${totalPnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
              {totalPnl >= 0 ? "+" : ""}${totalPnl.toFixed(0)}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500 uppercase tracking-widest">Avg Score</div>
            <div className="text-xl font-bold text-amber-400">{avgScore}</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500 uppercase tracking-widest">Days Traded</div>
            <div className="text-xl font-bold text-zinc-200">{totalDays}</div>
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className="relative flex-1">
        {/* Month labels */}
        <div className="flex mb-1 ml-6">
          {weeks.map((_, wi) => {
            const label = monthLabels.find(m => m.col === wi);
            return (
              <div key={wi} className="w-4 flex-shrink-0 text-[9px] text-zinc-500 uppercase tracking-wider" style={{ marginRight: 2 }}>
                {label?.label ?? ""}
              </div>
            );
          })}
        </div>

        <div className="flex gap-0.5">
          {/* Day-of-week labels */}
          <div className="flex flex-col gap-0.5 mr-1">
            {DAYS_SHORT.map((d, i) => (
              <div key={i} className="h-4 w-4 text-[9px] text-zinc-600 flex items-center justify-center">{d}</div>
            ))}
          </div>

          {/* Weeks */}
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-0.5">
              {week.map((day, di) => (
                <div
                  key={di}
                  className={`w-4 h-4 rounded-sm cursor-pointer transition-transform hover:scale-125 ${
                    day === null
                      ? "bg-transparent"
                      : `${scoreColor(day.score)} ${scoreOpacity(day.score)}`
                  }`}
                  onMouseEnter={(e) => {
                    if (day) {
                      setHovered(day);
                      setTooltip({ x: e.clientX, y: e.clientY });
                    }
                  }}
                  onMouseLeave={() => setHovered(null)}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 mt-5">
          <span className="text-xs text-zinc-500">Less active</span>
          {[null, 35, 50, 65, 80].map((s, i) => (
            <div key={i} className={`w-4 h-4 rounded-sm ${scoreColor(s)} ${scoreOpacity(s)}`} />
          ))}
          <span className="text-xs text-zinc-500">More active</span>
          <div className="ml-8 flex items-center gap-3">
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-cyan-500" /><span className="text-xs text-zinc-400">Disciplined 75+</span></div>
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-amber-400" /><span className="text-xs text-zinc-400">Mixed 55–74</span></div>
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-rose-500" /><span className="text-xs text-zinc-400">Reactive &lt;55</span></div>
          </div>
        </div>

        {/* Stat pills below heatmap */}
        <div className="flex gap-4 mt-8">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-5 py-3">
            <div className="text-xs text-zinc-500 uppercase tracking-widest mb-1">Disciplined days</div>
            <div className="text-2xl font-bold text-cyan-400">{disciplinedDays}</div>
            <div className="text-xs text-zinc-600">{Math.round(disciplinedDays / totalDays * 100)}% of active days</div>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-5 py-3">
            <div className="text-xs text-zinc-500 uppercase tracking-widest mb-1">Reactive days</div>
            <div className="text-2xl font-bold text-rose-400">{reactiveDays}</div>
            <div className="text-xs text-zinc-600">{Math.round(reactiveDays / totalDays * 100)}% of active days</div>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-5 py-3">
            <div className="text-xs text-zinc-500 uppercase tracking-widest mb-1">Longest disciplined streak</div>
            <div className="text-2xl font-bold text-zinc-200">11 days</div>
            <div className="text-xs text-zinc-600">Mar 4 – Mar 17</div>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-5 py-3">
            <div className="text-xs text-zinc-500 uppercase tracking-widest mb-1">Worst month behavior</div>
            <div className="text-2xl font-bold text-amber-400">Jan 2026</div>
            <div className="text-xs text-zinc-600">avg score 48 — most reactive</div>
          </div>
        </div>
      </div>

      {/* Tooltip */}
      {hovered && (
        <div
          className="fixed z-50 pointer-events-none bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs shadow-xl"
          style={{ left: tooltip.x + 12, top: tooltip.y - 60 }}
        >
          <div className="font-bold text-zinc-200 mb-1">{hovered.date}</div>
          {hovered.score !== null ? (
            <>
              <div className="text-zinc-400">Score: <span className="text-zinc-200">{hovered.score}</span></div>
              <div className="text-zinc-400">Trades: <span className="text-zinc-200">{hovered.trades}</span></div>
              <div className="text-zinc-400">P&L: <span className={hovered.pnl! >= 0 ? "text-cyan-400" : "text-rose-400"}>{hovered.pnl! >= 0 ? "+" : ""}${hovered.pnl!.toFixed(2)}</span></div>
            </>
          ) : (
            <div className="text-zinc-500">No trades</div>
          )}
        </div>
      )}
    </div>
  );
}
