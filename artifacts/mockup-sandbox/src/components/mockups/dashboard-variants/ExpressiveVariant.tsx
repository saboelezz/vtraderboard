import { useState } from "react";

// Monthly view — cells are large and communicate behavioral state through visual texture,
// not just a number. The texture IS the primary data.

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = "April 2026";
const MONTH_START_DOW = 2; // April 1 2026 = Wednesday

const MOCK_DAYS: Record<number, { score: number; trades: number; pnl: number; tags: string[] }> = {
  1:  { score: 44, trades: 8,  pnl: -180, tags: ["FOMO", "Oversizing"] },
  2:  { score: 71, trades: 4,  pnl: 220,  tags: ["Systematic"] },
  7:  { score: 82, trades: 3,  pnl: 540,  tags: ["Patient", "Breakout"] },
  8:  { score: 38, trades: 12, pnl: -320, tags: ["Revenge", "FOMO"] },
  9:  { score: 66, trades: 5,  pnl: 110,  tags: ["Systematic"] },
  14: { score: 78, trades: 3,  pnl: 348,  tags: ["Patient"] },
  15: { score: 49, trades: 9,  pnl: -95,  tags: ["Hesitation", "Stress"] },
  21: { score: 55, trades: 6,  pnl: 60,   tags: ["News-driven"] },
  22: { score: 29, trades: 14, pnl: -510, tags: ["Revenge", "FOMO", "Oversizing"] },
  28: { score: 88, trades: 2,  pnl: 720,  tags: ["Patient", "Systematic"] },
  29: { score: 73, trades: 4,  pnl: 190,  tags: ["Breakout"] },
};

// Visual texture patterns via SVG inline patterns
function CellTexture({ score }: { score: number }) {
  const id = `pat-${score}`;
  if (score >= 75) {
    // Disciplined: clean concentric rings, soft teal
    return (
      <svg className="absolute inset-0 w-full h-full opacity-30" aria-hidden>
        <circle cx="50%" cy="50%" r="28%" stroke="#22d3ee" strokeWidth="1" fill="none" />
        <circle cx="50%" cy="50%" r="18%" stroke="#22d3ee" strokeWidth="0.8" fill="none" />
        <circle cx="50%" cy="50%" r="8%" stroke="#22d3ee" strokeWidth="0.6" fill="none" />
        <line x1="50%" y1="20%" x2="50%" y2="80%" stroke="#22d3ee" strokeWidth="0.4" opacity="0.5" />
        <line x1="20%" y1="50%" x2="80%" y2="50%" stroke="#22d3ee" strokeWidth="0.4" opacity="0.5" />
      </svg>
    );
  }
  if (score >= 55) {
    // Mixed: scattered dots, amber
    const dots = [[30,30],[70,25],[55,60],[20,65],[75,70],[45,40],[65,50]];
    return (
      <svg className="absolute inset-0 w-full h-full opacity-25" aria-hidden>
        {dots.map(([cx, cy], i) => (
          <circle key={i} cx={`${cx}%`} cy={`${cy}%`} r={i % 2 === 0 ? "2.5%" : "1.5%"} fill="#fbbf24" />
        ))}
      </svg>
    );
  }
  // Reactive: irregular jagged marks, rose
  const lines = [
    [15,20,35,45],[55,15,40,50],[70,25,85,60],[20,70,50,80],[60,55,80,85],[30,40,10,70]
  ];
  return (
    <svg className="absolute inset-0 w-full h-full opacity-30" aria-hidden>
      {lines.map(([x1,y1,x2,y2], i) => (
        <line key={i} x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}
          stroke="#f43f5e" strokeWidth={i % 3 === 0 ? "1.5" : "0.8"} />
      ))}
    </svg>
  );
}

function scoreLabel(score: number) {
  if (score >= 75) return { text: "Disciplined", color: "text-cyan-400", bg: "bg-cyan-950/50 border-cyan-900" };
  if (score >= 55) return { text: "Mixed",       color: "text-amber-400", bg: "bg-amber-950/50 border-amber-900" };
  return               { text: "Reactive",    color: "text-rose-400",  bg: "bg-rose-950/50 border-rose-900" };
}

export function ExpressiveVariant() {
  const [selected, setSelected] = useState<number | null>(14);

  const totalDays = 30;
  const days: (number | null)[] = [];
  for (let i = 0; i < MONTH_START_DOW; i++) days.push(null);
  for (let d = 1; d <= totalDays; d++) days.push(d);
  while (days.length % 7 !== 0) days.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  const sel = selected !== null ? MOCK_DAYS[selected] : null;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex font-sans">
      {/* Left panel: calendar */}
      <div className="flex-1 p-8 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <div className="text-xs text-zinc-500 uppercase tracking-widest mb-0.5">Dashboard</div>
            <div className="text-xl font-semibold">{MONTH}</div>
          </div>
          <div className="flex gap-4 text-sm">
            <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-cyan-500" /><span className="text-zinc-400">Disciplined 75+</span></div>
            <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-amber-400" /><span className="text-zinc-400">Mixed 55–74</span></div>
            <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-zinc-400">Reactive &lt;55</span></div>
          </div>
        </div>

        {/* Day-of-week headers */}
        <div className="grid grid-cols-7 gap-2 mb-2">
          {DAYS_OF_WEEK.map(d => (
            <div key={d} className="text-center text-xs text-zinc-600 uppercase tracking-widest">{d}</div>
          ))}
        </div>

        {/* Calendar grid */}
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 gap-2 mb-2">
            {week.map((day, di) => {
              if (day === null) return <div key={di} />;
              const data = MOCK_DAYS[day];
              const isSelected = selected === day;

              if (!data) {
                // Empty day (no trades)
                return (
                  <div key={di}
                    className="relative aspect-square rounded-xl border border-zinc-800/50 bg-zinc-900/30 flex items-start p-2 cursor-pointer hover:border-zinc-700 transition-colors"
                    onClick={() => setSelected(day)}
                  >
                    <span className="text-xs text-zinc-700">{day}</span>
                  </div>
                );
              }

              const { text, color, bg } = scoreLabel(data.score);
              return (
                <div key={di}
                  className={`relative aspect-square rounded-xl border overflow-hidden flex flex-col p-2 cursor-pointer transition-all ${
                    isSelected ? "border-white/30 ring-1 ring-white/20 scale-[1.03]" : `${bg} hover:scale-[1.02]`
                  }`}
                  onClick={() => setSelected(day)}
                >
                  {/* Texture layer */}
                  <CellTexture score={data.score} />

                  {/* Content overlay */}
                  <div className="relative z-10 flex flex-col h-full justify-between">
                    <span className="text-xs text-zinc-400">{day}</span>
                    <div>
                      <div className={`text-lg font-bold leading-none ${color}`}>{data.score}</div>
                      <div className={`text-[9px] uppercase tracking-widest ${color} opacity-70`}>{text}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Right panel: day detail */}
      <div className="w-72 border-l border-zinc-800 p-6 flex flex-col">
        {sel && selected ? (
          <>
            <div className="text-xs text-zinc-500 uppercase tracking-widest mb-1">April {selected}, 2026</div>
            <div className={`text-3xl font-bold mb-0.5 ${scoreLabel(sel.score).color}`}>{sel.score}</div>
            <div className={`text-xs uppercase tracking-widest mb-5 ${scoreLabel(sel.score).color} opacity-70`}>{scoreLabel(sel.score).text}</div>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-zinc-900 rounded-lg p-3">
                <div className="text-xs text-zinc-500 mb-0.5">Trades</div>
                <div className="text-xl font-semibold">{sel.trades}</div>
              </div>
              <div className="bg-zinc-900 rounded-lg p-3">
                <div className="text-xs text-zinc-500 mb-0.5">P&L</div>
                <div className={`text-xl font-semibold ${sel.pnl >= 0 ? "text-cyan-400" : "text-rose-400"}`}>
                  {sel.pnl >= 0 ? "+" : ""}${sel.pnl}
                </div>
              </div>
            </div>

            <div className="mb-6">
              <div className="text-xs text-zinc-500 uppercase tracking-widest mb-2">Behavioral tags</div>
              <div className="flex flex-wrap gap-1.5">
                {sel.tags.map(t => (
                  <span key={t} className="text-xs px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">{t}</span>
                ))}
              </div>
            </div>

            <div className="bg-zinc-900 rounded-xl p-4 flex-1">
              <div className="text-xs text-zinc-500 uppercase tracking-widest mb-2">AI Coach</div>
              <div className="text-sm text-zinc-300 leading-relaxed">
                {sel.score >= 75
                  ? "Clean session. You waited for confirmation before sizing in and cut the one loser quickly. This is your process working."
                  : sel.score >= 55
                  ? "Decent discipline overall but you second-guessed two setups that looked valid on entry. Trust your criteria."
                  : "Emotional escalation pattern. Three trades after the first loss show classic revenge sizing. Enforce a 15-min break rule."}
              </div>
            </div>
          </>
        ) : (
          <div className="text-sm text-zinc-600 mt-8">Click any trading day to see behavioral detail.</div>
        )}
      </div>
    </div>
  );
}
