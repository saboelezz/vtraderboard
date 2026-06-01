import { useState } from "react";

// The calendar is replaced by a vertical coaching feed.
// Each day is an entry in a private trading journal — behavioral headline first,
// numbers secondary. Feels like reading a coaching notebook.

type FilterType = "all" | "disciplined" | "mixed" | "reactive";

const ENTRIES = [
  {
    date: "Wed, April 28",
    iso: "2026-04-28",
    score: 88,
    trades: 2,
    pnl: 720,
    headline: "Exceptional session — two high-conviction entries, held through noise.",
    detail: "You waited 90 minutes before placing your first trade. Both entries had clear structure. This is what selective trading looks like.",
    tags: ["Patient", "Systematic"],
    mood: "Focused",
  },
  {
    date: "Tue, April 29",
    iso: "2026-04-29",
    score: 73,
    trades: 4,
    pnl: 190,
    headline: "Solid discipline but one impulsive exit cost you.",
    detail: "Three out of four trades followed your plan. The third exit was early — you closed a winner at +$40 that ran to +$190. Work on holding time.",
    tags: ["Breakout"],
    mood: "Confident",
  },
  {
    date: "Mon, April 21",
    iso: "2026-04-21",
    score: 55,
    trades: 6,
    pnl: 60,
    headline: "Mixed signals — volume driven by news, not your edge.",
    detail: "Three of your six trades were news-reactive. You made money, but the process was noisy. Your news-day performance historically underperforms by 40%.",
    tags: ["News-driven"],
    mood: "Distracted",
  },
  {
    date: "Tue, April 14",
    iso: "2026-04-14",
    score: 78,
    trades: 3,
    pnl: 348,
    headline: "Patient and systematic. Waited for clear breakouts.",
    detail: "You passed on 2 marginal setups that would have been losing trades. Discipline in not-trading is as important as discipline in execution.",
    tags: ["Patient"],
    mood: "Focused",
  },
  {
    date: "Mon, April 15",
    iso: "2026-04-15",
    score: 49,
    trades: 9,
    pnl: -95,
    headline: "Stress-driven overactivity — nine trades is twice your edge zone.",
    detail: "You performed best on days with 3–5 trades. Today's volume suggests anxiety, not opportunity. The last four trades had no setup narrative.",
    tags: ["Hesitation", "Stress"],
    mood: "Anxious",
  },
  {
    date: "Wed, April 8",
    iso: "2026-04-08",
    score: 38,
    trades: 12,
    pnl: -320,
    headline: "Revenge cycle — loss triggered a spiral that didn't stop.",
    detail: "After trade 3 (−$210), you placed 9 more trades in 2 hours. Your win rate on trades 4–12 was 0%. The first loss was acceptable. The rest were compulsive.",
    tags: ["Revenge", "FOMO"],
    mood: "Anxious",
  },
  {
    date: "Tue, April 9",
    iso: "2026-04-09",
    score: 66,
    trades: 5,
    pnl: 110,
    headline: "Recovery session — process reset after yesterday's spiral.",
    detail: "Coming back disciplined after a −$320 day is genuinely difficult. You reduced size, followed the plan, and protected capital. This is the right response.",
    tags: ["Systematic"],
    mood: "Neutral",
  },
  {
    date: "Tue, April 1",
    iso: "2026-04-01",
    score: 44,
    trades: 8,
    pnl: -180,
    headline: "Month opener derailed by FOMO on BTC spike.",
    detail: "The 09:30 move triggered two immediate entries without your usual criteria check. Both lost. The six subsequent trades were attempts to recover — none succeeded.",
    tags: ["FOMO", "Oversizing"],
    mood: "Distracted",
  },
  {
    date: "Thu, April 2",
    iso: "2026-04-02",
    score: 71,
    trades: 4,
    pnl: 220,
    headline: "Course-corrected: smaller, intentional, systematic.",
    detail: "You applied your post-reactive reset protocol. Each entry had a written rationale. Sizing stayed within plan. Good response to the previous day.",
    tags: ["Systematic"],
    mood: "Neutral",
  },
];

function scoreConfig(score: number) {
  if (score >= 75) return { label: "Disciplined", dot: "bg-cyan-400", bar: "bg-cyan-400", text: "text-cyan-400", badge: "bg-cyan-950 text-cyan-300 border border-cyan-800" };
  if (score >= 55) return { label: "Mixed",       dot: "bg-amber-400", bar: "bg-amber-400", text: "text-amber-400", badge: "bg-amber-950 text-amber-300 border border-amber-800" };
  return              { label: "Reactive",    dot: "bg-rose-500",  bar: "bg-rose-500",  text: "text-rose-400",  badge: "bg-rose-950 text-rose-300 border border-rose-800" };
}

function moodColor(mood: string) {
  const map: Record<string, string> = { Focused: "text-cyan-400", Confident: "text-green-400", Neutral: "text-zinc-400", Distracted: "text-amber-400", Anxious: "text-rose-400" };
  return map[mood] ?? "text-zinc-400";
}

export function FeedVariant() {
  const [filter, setFilter] = useState<FilterType>("all");
  const [expanded, setExpanded] = useState<string | null>("2026-04-28");

  const filtered = ENTRIES.filter(e => {
    if (filter === "all") return true;
    if (filter === "disciplined") return e.score >= 75;
    if (filter === "mixed") return e.score >= 55 && e.score < 75;
    return e.score < 55;
  });

  const totalPnl = ENTRIES.reduce((s, e) => s + e.pnl, 0);
  const avgScore = Math.round(ENTRIES.reduce((s, e) => s + e.score, 0) / ENTRIES.length);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans">
      {/* Top bar */}
      <div className="border-b border-zinc-800 px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="text-sm font-semibold text-zinc-200">Trading Journal</div>
          <div className="text-xs text-zinc-600">April 2026</div>
        </div>
        <div className="flex items-center gap-5 text-sm">
          <div><span className="text-zinc-500">Net P&L </span><span className={totalPnl >= 0 ? "text-cyan-400 font-semibold" : "text-rose-400 font-semibold"}>{totalPnl >= 0 ? "+" : ""}${totalPnl}</span></div>
          <div><span className="text-zinc-500">Avg score </span><span className="text-amber-400 font-semibold">{avgScore}/100</span></div>
          <div><span className="text-zinc-500">Days </span><span className="text-zinc-300 font-semibold">{ENTRIES.length}</span></div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-8 py-6">
        {/* Filter pills */}
        <div className="flex items-center gap-2 mb-6">
          <span className="text-xs text-zinc-500 uppercase tracking-widest mr-2">Filter</span>
          {(["all","disciplined","mixed","reactive"] as FilterType[]).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`text-xs px-3 py-1.5 rounded-full capitalize transition-colors ${
                filter === f
                  ? "bg-zinc-100 text-zinc-900 font-semibold"
                  : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Feed entries */}
        <div className="space-y-3">
          {filtered.map(entry => {
            const cfg = scoreConfig(entry.score);
            const isOpen = expanded === entry.iso;

            return (
              <div
                key={entry.iso}
                className={`rounded-2xl border transition-all cursor-pointer ${
                  isOpen ? "border-zinc-600 bg-zinc-900" : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                }`}
                onClick={() => setExpanded(isOpen ? null : entry.iso)}
              >
                {/* Entry header */}
                <div className="px-5 py-4 flex items-start gap-4">
                  {/* Score bar */}
                  <div className="flex flex-col items-center gap-1 pt-0.5 flex-shrink-0">
                    <div className={`w-1.5 h-12 rounded-full ${cfg.bar} opacity-80`} style={{ height: `${Math.round(entry.score * 0.48)}px` }} />
                    <div className={`text-xs font-bold ${cfg.text}`}>{entry.score}</div>
                  </div>

                  {/* Main content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-xs text-zinc-500">{entry.date}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${cfg.badge}`}>{cfg.label}</span>
                      <span className={`text-xs ${moodColor(entry.mood)} ml-auto`}>↳ {entry.mood}</span>
                    </div>
                    <div className="text-sm font-medium text-zinc-200 leading-snug mb-2">{entry.headline}</div>
                    <div className="flex items-center gap-3 text-xs text-zinc-500">
                      <span>{entry.trades} trades</span>
                      <span className={entry.pnl >= 0 ? "text-cyan-400" : "text-rose-400"}>{entry.pnl >= 0 ? "+" : ""}${entry.pnl}</span>
                      <div className="flex gap-1 ml-1">
                        {entry.tags.map(t => (
                          <span key={t} className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-400">{t}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Expanded detail */}
                {isOpen && (
                  <div className="px-5 pb-4 pt-1 border-t border-zinc-800">
                    <div className="flex gap-2 mb-3">
                      <div className="w-5 h-5 rounded-full bg-blue-950 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-blue-400 text-[9px]">AI</span>
                      </div>
                      <p className="text-sm text-zinc-400 leading-relaxed">{entry.detail}</p>
                    </div>
                    <button className="text-xs text-zinc-600 hover:text-zinc-400 underline transition-colors">
                      Open full day view →
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-12 text-zinc-600 text-sm">No {filter} days this month.</div>
        )}
      </div>
    </div>
  );
}
