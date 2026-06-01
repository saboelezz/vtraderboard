import { useState } from "react";

// HYPOTHESIS: Behavior change comes from feedback loops, not analytics.
// Frame the dashboard like a sports report card — letter grades, streaks,
// achievements, daily progress. The trader walks away knowing how to "level up,"
// not staring at numbers. Gamification serves discipline.

type Grade = "A+" | "A" | "B+" | "B" | "C" | "D" | "F";

const DAY_GRADES: { d: string; date: string; grade: Grade; pnl: number; trades: number; tag: string }[] = [
  { d: "Mon", date: "Apr 28", grade: "B",  pnl:   420, trades: 6,  tag: "STEADY" },
  { d: "Tue", date: "Apr 29", grade: "D",  pnl:  -180, trades: 14, tag: "OVERTRADED" },
  { d: "Wed", date: "Apr 30", grade: "A",  pnl:  1247, trades: 5,  tag: "DISCIPLINED" },
  { d: "Thu", date: "May 1",  grade: "B+", pnl:   380, trades: 7,  tag: "PATIENT" },
  { d: "Fri", date: "May 2",  grade: "A+", pnl:  2350, trades: 4,  tag: "PEAK FORM" },
];

interface Achievement { name: string; desc: string; tier: "gold" | "silver" | "bronze"; unlocked: boolean; progress?: number }

const ACHIEVEMENTS: Achievement[] = [
  { name: "Diamond Hands",  desc: "Hold a winner 3+ days", tier: "gold",   unlocked: true, progress: 100 },
  { name: "Stop Disciple",  desc: "30 stops respected",     tier: "silver", unlocked: true, progress: 100 },
  { name: "Cold Blooded",   desc: "0 revenge trades · wk",  tier: "gold",   unlocked: false, progress: 78 },
  { name: "Patience Saint", desc: "Avg hold > 1h · 5 days", tier: "silver", unlocked: false, progress: 60 },
  { name: "Risk Surgeon",   desc: "Max DD < 2% · month",   tier: "bronze", unlocked: true, progress: 100 },
  { name: "Friday Closer",  desc: "Green every Friday · Q",tier: "gold",   unlocked: false, progress: 45 },
];

const RADAR_AXES = [
  { label: "Discipline", v: 78 },
  { label: "Patience",   v: 84 },
  { label: "Risk Mgmt",  v: 91 },
  { label: "Sizing",     v: 62 },
  { label: "Selection",  v: 71 },
  { label: "Recovery",   v: 55 },
];

const GRADE_STYLE: Record<Grade, { fg: string; bg: string }> = {
  "A+": { fg: "text-amber-300",  bg: "bg-gradient-to-br from-amber-500/30 to-yellow-700/30 border-amber-500/50" },
  "A":  { fg: "text-emerald-300", bg: "bg-gradient-to-br from-emerald-500/25 to-teal-700/20 border-emerald-500/40" },
  "B+": { fg: "text-emerald-400", bg: "bg-emerald-950/40 border-emerald-900" },
  "B":  { fg: "text-cyan-300",   bg: "bg-cyan-950/40 border-cyan-900" },
  "C":  { fg: "text-amber-400",  bg: "bg-amber-950/40 border-amber-900" },
  "D":  { fg: "text-orange-400", bg: "bg-orange-950/40 border-orange-900" },
  "F":  { fg: "text-rose-400",   bg: "bg-rose-950/40 border-rose-900" },
};

const TIER_STYLE: Record<Achievement["tier"], { ring: string; bg: string; chip: string }> = {
  gold:   { ring: "ring-amber-500/60",  bg: "bg-gradient-to-br from-amber-600/20 to-yellow-900/10",  chip: "text-amber-300" },
  silver: { ring: "ring-zinc-400/40",   bg: "bg-gradient-to-br from-zinc-500/15 to-zinc-700/10",     chip: "text-zinc-200" },
  bronze: { ring: "ring-orange-700/40", bg: "bg-gradient-to-br from-orange-700/20 to-amber-900/10", chip: "text-orange-300" },
};

function Radar({ axes }: { axes: typeof RADAR_AXES }) {
  const cx = 110, cy = 110, r = 88;
  const n = axes.length;
  const pts = axes.map((a, i) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    const rad = (a.v / 100) * r;
    return { x: cx + Math.cos(angle) * rad, y: cy + Math.sin(angle) * rad, a, i };
  });
  const polygonPoints = pts.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <svg viewBox="0 0 220 220" className="w-full h-full">
      {[1, 2, 3, 4].map((step) => {
        const sr = (r * step) / 4;
        const ringPts = Array.from({ length: n }, (_, i) => {
          const a = (Math.PI * 2 * i) / n - Math.PI / 2;
          return `${cx + Math.cos(a) * sr},${cy + Math.sin(a) * sr}`;
        }).join(" ");
        return <polygon key={step} points={ringPts} fill="none" stroke="#475569" strokeWidth="0.5" opacity="0.4" />;
      })}
      {Array.from({ length: n }, (_, i) => {
        const a = (Math.PI * 2 * i) / n - Math.PI / 2;
        return <line key={i} x1={cx} y1={cy} x2={cx + Math.cos(a) * r} y2={cy + Math.sin(a) * r} stroke="#475569" strokeWidth="0.5" opacity="0.4" />;
      })}
      <polygon points={polygonPoints} fill="rgba(251,191,36,0.18)" stroke="#fbbf24" strokeWidth="1.5" />
      {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="3" fill="#fbbf24" stroke="#0c0a09" strokeWidth="1.5" />)}
      {axes.map((a, i) => {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        const lx = cx + Math.cos(angle) * (r + 18);
        const ly = cy + Math.sin(angle) * (r + 18);
        return (
          <text key={a.label} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle"
            className="fill-zinc-400" style={{ fontSize: 9, fontWeight: 600, letterSpacing: 0.5 }}>
            {a.label.toUpperCase()}
          </text>
        );
      })}
    </svg>
  );
}

export function ScorecardReport() {
  const [tab, setTab] = useState<"week" | "month" | "ytd">("week");

  return (
    <div className="min-h-screen bg-[#0c0a09] text-zinc-200" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <div className="mx-auto max-w-[1100px] px-8 py-9">

        {/* Card frame — gold border, sports card aesthetic */}
        <div className="relative bg-gradient-to-br from-zinc-950 via-zinc-950 to-amber-950/10 border-2 border-amber-700/40 rounded-3xl p-8 shadow-2xl shadow-black/50 overflow-hidden">
          {/* watermark */}
          <div className="absolute top-6 right-6 text-[80px] font-black text-amber-500/5 leading-none select-none pointer-events-none">TBA</div>

          {/* HEADER */}
          <header className="flex items-end justify-between mb-8 pb-5 border-b border-amber-900/30">
            <div>
              <div className="text-[10px] uppercase tracking-[0.3em] text-amber-500 font-bold mb-1">Performance Scorecard</div>
              <h1 className="text-3xl font-bold text-zinc-50 tracking-tight">Trader X · Week of May 2</h1>
              <p className="text-[12px] text-zinc-500 mt-1">Issued by your Trade Behavior Coach · Season 2026</p>
            </div>
            <div className="flex gap-1 bg-zinc-950 border border-amber-900/30 rounded-lg p-1">
              {(["week","month","ytd"] as const).map(p => (
                <button key={p} onClick={() => setTab(p)}
                  className={`px-3 py-1 rounded text-[11px] uppercase tracking-wider font-bold transition-all ${tab === p ? "bg-amber-500 text-zinc-950" : "text-zinc-500 hover:text-amber-400"}`}>
                  {p}
                </button>
              ))}
            </div>
          </header>

          {/* OVERALL GRADE + STREAKS */}
          <section className="grid grid-cols-12 gap-6 mb-8">
            {/* Big grade */}
            <div className="col-span-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2">Overall grade</div>
              <div className="relative">
                <div className="text-[140px] leading-none font-black text-transparent bg-clip-text bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-600">
                  B+
                </div>
                <div className="absolute -top-3 -right-3 h-10 w-10 rounded-full bg-emerald-500 text-zinc-950 flex items-center justify-center text-xs font-black">↑2</div>
              </div>
              <div className="text-sm text-zinc-400 mt-2">Up from <span className="line-through text-zinc-600">B−</span> last week</div>
            </div>

            {/* Streaks */}
            <div className="col-span-4 space-y-3">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2">Active streaks</div>
              {[
                { num: 4, label: "DAYS · DISCIPLINE > 70", color: "text-emerald-400", fire: true },
                { num: 12, label: "STOPS · NONE VIOLATED", color: "text-cyan-400", fire: false },
                { num: 3, label: "WEEKS · NET POSITIVE", color: "text-amber-400", fire: true },
              ].map(s => (
                <div key={s.label} className="flex items-baseline gap-3 border-b border-zinc-900 pb-2">
                  <span className={`text-3xl font-black tabular-nums ${s.color}`}>{s.num}</span>
                  <span className="text-[11px] text-zinc-400 font-semibold tracking-wide">{s.label}</span>
                  {s.fire && <span className="ml-auto text-amber-400 text-lg" aria-hidden>※</span>}
                </div>
              ))}
            </div>

            {/* Headline P&L card */}
            <div className="col-span-4 bg-zinc-950 border border-emerald-900/40 rounded-2xl p-5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Net P&L · Week</div>
              <div className="text-4xl font-black text-emerald-400 tabular-nums mt-1">+$4,217</div>
              <div className="text-[11px] text-emerald-500/70 mb-4">Best week in 4 months</div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div><div className="text-zinc-500">Win rate</div><div className="text-zinc-100 font-semibold tabular-nums">62%</div></div>
                <div><div className="text-zinc-500">Trades</div><div className="text-zinc-100 font-semibold tabular-nums">36</div></div>
                <div><div className="text-zinc-500">Best day</div><div className="text-emerald-400 font-semibold tabular-nums">+$2,350</div></div>
                <div><div className="text-zinc-500">Worst day</div><div className="text-rose-400 font-semibold tabular-nums">−$180</div></div>
              </div>
            </div>
          </section>

          {/* DAILY GRADE STRIP */}
          <section className="mb-8">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Daily report</div>
            <div className="grid grid-cols-5 gap-3">
              {DAY_GRADES.map((g) => {
                const style = GRADE_STYLE[g.grade];
                return (
                  <div key={g.d} className={`border rounded-2xl p-4 ${style.bg} relative`}>
                    <div className="flex items-baseline justify-between mb-2">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">{g.d}</div>
                        <div className="text-[10px] text-zinc-500">{g.date}</div>
                      </div>
                      <div className={`text-4xl font-black tabular-nums ${style.fg}`}>{g.grade}</div>
                    </div>
                    <div className={`text-base font-bold tabular-nums ${g.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {g.pnl >= 0 ? "+" : "−"}${Math.abs(g.pnl)}
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-1">{g.trades} trades</div>
                    <div className="mt-2 inline-block px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider bg-zinc-950/60 border border-zinc-800 text-zinc-300">
                      {g.tag}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* RADAR + ACHIEVEMENTS */}
          <section className="grid grid-cols-12 gap-6">
            <div className="col-span-5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Skill radar</div>
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 flex items-center gap-4">
                <div className="w-56 h-56 flex-none"><Radar axes={RADAR_AXES} /></div>
                <div className="flex-1 space-y-1.5 text-[11px]">
                  {RADAR_AXES.map(a => (
                    <div key={a.label} className="flex justify-between border-b border-zinc-900 pb-1">
                      <span className="text-zinc-400">{a.label}</span>
                      <span className="tabular-nums font-semibold text-amber-400">{a.v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="col-span-7">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3 flex justify-between">
                <span>Achievements · {ACHIEVEMENTS.filter(a => a.unlocked).length}/{ACHIEVEMENTS.length} unlocked</span>
                <span className="text-zinc-600 normal-case tracking-normal">Tap to view criteria</span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {ACHIEVEMENTS.map(a => {
                  const ts = TIER_STYLE[a.tier];
                  return (
                    <div key={a.name}
                      className={`relative rounded-2xl p-3.5 border ${ts.bg} ${a.unlocked ? `border-transparent ring-2 ${ts.ring}` : "border-zinc-900 grayscale opacity-70"}`}>
                      {/* Tier symbol */}
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center mb-2 ${ts.bg} ${ts.chip} text-sm font-black border ${a.unlocked ? "border-current" : "border-zinc-800"}`}>
                        ★
                      </div>
                      <div className={`text-[12px] font-bold ${a.unlocked ? ts.chip : "text-zinc-500"}`}>{a.name}</div>
                      <div className="text-[10px] text-zinc-500 mt-0.5 leading-snug">{a.desc}</div>
                      {!a.unlocked && a.progress != null && (
                        <div className="mt-2">
                          <div className="h-1 bg-zinc-900 rounded-full overflow-hidden">
                            <div className="h-full bg-zinc-600" style={{ width: `${a.progress}%` }} />
                          </div>
                          <div className="text-[9px] text-zinc-600 mt-0.5 tabular-nums">{a.progress}%</div>
                        </div>
                      )}
                      {a.unlocked && <div className="text-[9px] text-emerald-500 mt-2 font-bold uppercase tracking-wider">Earned</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* COACH'S NOTE — bottom signature */}
          <footer className="mt-8 pt-5 border-t border-amber-900/30 flex items-start gap-4">
            <div className="text-amber-400 text-2xl leading-none flex-none mt-1">"</div>
            <p className="text-[13px] text-zinc-300 italic leading-relaxed flex-1">
              Strong week — your patience score is up 14 points and you didn't violate a single stop after Tuesday. To reach <span className="text-amber-400 not-italic font-semibold">A grade</span> next week, work on sizing consistency. Your trade size variance is your biggest leak.
            </p>
            <div className="flex-none text-right">
              <div className="text-amber-400 font-serif text-lg italic">— TBA Coach</div>
              <div className="text-[10px] text-zinc-600 mt-0.5">Issued May 3, 2026</div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
