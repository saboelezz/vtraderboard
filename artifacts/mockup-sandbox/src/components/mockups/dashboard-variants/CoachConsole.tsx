import { useState } from "react";

// HYPOTHESIS: Insights land deeper as a conversation than as a dashboard.
// The coach speaks first; the trader answers with chips. Data is *evidence*
// inside the message, not a chart you read in isolation.

type Severity = "praise" | "neutral" | "warn" | "alarm";

interface Sparkline { points: number[]; color: string }

interface Message {
  id: string;
  time: string;
  severity: Severity;
  title: string;
  body: string;
  evidence?: { kind: "spark"; data: Sparkline } | { kind: "stat"; label: string; value: string; sub: string } | { kind: "tags"; items: { label: string; tone: string }[] };
  replies: string[];
}

const THREAD: Message[] = [
  {
    id: "m1", time: "09:14", severity: "praise",
    title: "You held winners 2.3× longer than losers this week.",
    body: "That ratio flipped two weeks ago — losers were actually held 40% longer back then. Whatever you changed about your exits, keep doing it.",
    evidence: { kind: "stat", label: "Avg hold ratio · winners ÷ losers", value: "2.31×", sub: "↑ from 0.71× three weeks ago" },
    replies: ["What changed?", "Show me the trades", "Quiet for now"],
  },
  {
    id: "m2", time: "10:42", severity: "warn",
    title: "There's a Tuesday problem.",
    body: "Last 6 Tuesdays you've averaged −$148 net, with 3.2× your normal trade count. Tuesday isn't a market problem — it's a sizing problem. You're entering smaller positions but more of them.",
    evidence: { kind: "spark", data: { points: [80, 60, 35, 50, 25, 40, 20, 15, 30, 10], color: "#fbbf24" } },
    replies: ["Block Tuesday entries", "Compare to Mondays", "Explain why"],
  },
  {
    id: "m3", time: "12:08", severity: "alarm",
    title: "Revenge pattern detected after the SOL stop-out.",
    body: "Within 18 minutes of taking that −$340 loss, you opened 4 new positions. 3 of them were oversized vs. your weekly median. Two lost. Net: −$520 in 23 minutes.",
    evidence: { kind: "tags", items: [
      { label: "REVENGE", tone: "bg-rose-950 text-rose-300 border-rose-900" },
      { label: "OVERSIZED", tone: "bg-rose-950 text-rose-300 border-rose-900" },
      { label: "<20 MIN AFTER LOSS", tone: "bg-zinc-900 text-zinc-300 border-zinc-800" },
    ]},
    replies: ["Set a 30-min cool-down", "Show the trades", "Mute this pattern"],
  },
  {
    id: "m4", time: "14:30", severity: "neutral",
    title: "Your discipline score climbed 11 points this week.",
    body: "Up to 78 from 67. Mostly driven by better stop-loss adherence (you violated stops on 2 trades vs 7 last week) and zero overnight position-size drift.",
    evidence: { kind: "spark", data: { points: [62, 65, 60, 67, 68, 71, 74, 76, 78, 78], color: "#34d399" } },
    replies: ["What's holding me back from 90?", "Project 30-day forecast", "Got it"],
  },
  {
    id: "m5", time: "16:55", severity: "praise",
    title: "BTC long this morning was textbook.",
    body: "You waited 47 minutes for the breakout retest, sized at 1.0× your weekly median, and exited 38% above your initial target. That's the playbook. Replicate this setup.",
    evidence: { kind: "stat", label: "Setup quality score", value: "94 / 100", sub: "Top 4% of your trades this quarter" },
    replies: ["Pin this as 'reference trade'", "Find similar setups", "Thanks"],
  },
];

const SEVERITY_CONF: Record<Severity, { ring: string; dot: string; label: string }> = {
  praise: { ring: "border-emerald-900/60", dot: "bg-emerald-400", label: "WIN" },
  neutral: { ring: "border-violet-900/60", dot: "bg-violet-400", label: "NOTE" },
  warn: { ring: "border-amber-900/60", dot: "bg-amber-400", label: "WATCH" },
  alarm: { ring: "border-rose-900/60", dot: "bg-rose-400", label: "ALERT" },
};

function MiniSpark({ data }: { data: Sparkline }) {
  const w = 200, h = 44;
  const max = Math.max(...data.points), min = Math.min(...data.points);
  const norm = (v: number) => h - ((v - min) / Math.max(1, max - min)) * (h - 4) - 2;
  const step = w / (data.points.length - 1);
  const path = data.points.map((p, i) => `${i === 0 ? "M" : "L"} ${i * step} ${norm(p)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-11">
      <path d={path} fill="none" stroke={data.color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={(data.points.length - 1) * step} cy={norm(data.points[data.points.length - 1])} r="2.5" fill={data.color} />
    </svg>
  );
}

export function CoachConsole() {
  const [pinned, setPinned] = useState<string[]>(["m1"]);

  return (
    <div className="min-h-screen bg-[#0b0a13] text-zinc-100 font-sans" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <div className="mx-auto max-w-[860px] px-8 py-10">
        {/* Header */}
        <header className="flex items-end justify-between mb-10 pb-6 border-b border-zinc-900">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-2 w-2 rounded-full bg-violet-400 animate-pulse" />
              <span className="text-[10px] uppercase tracking-[0.2em] text-violet-400 font-semibold">Coach is listening · live session</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">Today with your trading coach</h1>
            <p className="text-sm text-zinc-500 mt-1">Wednesday · 5 insights so far · last update 2 minutes ago</p>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Net P&L today</div>
            <div className="text-2xl font-semibold text-emerald-400 tabular-nums">+$1,247</div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Discipline 78 · ↑ 11 wk/wk</div>
          </div>
        </header>

        {/* Conversation */}
        <div className="space-y-7">
          {THREAD.map((m) => {
            const conf = SEVERITY_CONF[m.severity];
            const isPinned = pinned.includes(m.id);
            return (
              <article key={m.id} className="flex gap-4 group">
                {/* Coach avatar gutter */}
                <div className="flex-none w-9 pt-1 flex flex-col items-center gap-1">
                  <div className="h-9 w-9 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-700 flex items-center justify-center text-[11px] font-bold text-white shadow-lg shadow-violet-900/40">CO</div>
                  <div className="h-full w-px bg-zinc-900 mt-1" />
                </div>
                {/* Message body */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2 text-[10px]">
                    <span className="text-zinc-500 font-medium tabular-nums">{m.time}</span>
                    <span className={`h-1.5 w-1.5 rounded-full ${conf.dot}`} />
                    <span className="uppercase tracking-wider text-zinc-400 font-semibold">{conf.label}</span>
                  </div>
                  <div className={`bg-zinc-950 border ${conf.ring} rounded-2xl rounded-tl-sm px-5 py-4 shadow-xl shadow-black/20`}>
                    <h3 className="text-[15px] font-semibold leading-snug text-zinc-50 mb-1.5">{m.title}</h3>
                    <p className="text-[13px] leading-relaxed text-zinc-400">{m.body}</p>

                    {m.evidence?.kind === "stat" && (
                      <div className="mt-4 pt-4 border-t border-zinc-900 flex items-baseline justify-between gap-4">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">{m.evidence.label}</div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">{m.evidence.sub}</div>
                        </div>
                        <div className="text-2xl font-semibold tabular-nums text-zinc-100">{m.evidence.value}</div>
                      </div>
                    )}
                    {m.evidence?.kind === "spark" && (
                      <div className="mt-4 pt-4 border-t border-zinc-900">
                        <MiniSpark data={m.evidence.data} />
                      </div>
                    )}
                    {m.evidence?.kind === "tags" && (
                      <div className="mt-4 pt-4 border-t border-zinc-900 flex flex-wrap gap-1.5">
                        {m.evidence.items.map((t, i) => (
                          <span key={i} className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider border ${t.tone}`}>{t.label}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Reply chips */}
                  <div className="flex flex-wrap gap-1.5 mt-2.5 pl-1">
                    {m.replies.map((r) => (
                      <button key={r} className="text-[11px] px-2.5 py-1 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors">
                        {r}
                      </button>
                    ))}
                    <button onClick={() => setPinned(p => p.includes(m.id) ? p.filter(x => x !== m.id) : [...p, m.id])}
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ml-auto ${isPinned ? "bg-violet-950 border-violet-900 text-violet-300" : "bg-transparent border-zinc-800 text-zinc-600 hover:text-zinc-400"}`}>
                      {isPinned ? "✓ Pinned" : "Pin"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Trader input dock */}
        <div className="sticky bottom-0 left-0 right-0 mt-12 -mx-8 px-8 py-5 bg-gradient-to-t from-[#0b0a13] via-[#0b0a13] to-transparent">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center gap-3">
            <span className="h-2 w-2 rounded-full bg-emerald-400 flex-none" />
            <input className="flex-1 bg-transparent outline-none text-sm text-zinc-300 placeholder:text-zinc-600" placeholder="Ask your coach about today's trades…" />
            <div className="flex gap-1.5">
              {["Why am I losing on Tuesdays?", "Compare this week to last", "Show my best trade"].map((q) => (
                <button key={q} className="text-[11px] px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-zinc-200 transition-colors">{q}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
