import { useState } from "react";

// HYPOTHESIS: Cognitive load is the enemy. The dashboard answers ONE question
// at a time, in language a trader would say out loud — then offers the single
// next move worth taking. Everything else is hidden behind progressive disclosure.

type Question = "how" | "why" | "what";

const QUESTIONS: { id: Question; label: string; sub: string }[] = [
  { id: "how", label: "How am I doing?",  sub: "this week" },
  { id: "why", label: "Why?",              sub: "what drove it" },
  { id: "what", label: "What now?",       sub: "the next move" },
];

const DAILY_PNL = [
  { d: "Mon", v: 420 },
  { d: "Tue", v: -180 },
  { d: "Wed", v: 1247 },
  { d: "Thu", v: 380 },
  { d: "Fri", v: 2350 },
];

export function FocusAnswer() {
  const [q, setQ] = useState<Question>("how");

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100 selection:bg-emerald-500/30">
      <div className="mx-auto max-w-[920px] px-10 py-14">

        {/* Question switcher — soft, top-right */}
        <nav className="flex items-center justify-end mb-20">
          <div className="flex items-center gap-1 text-[11px] uppercase tracking-wider">
            <span className="text-zinc-600 mr-2">Ask:</span>
            {QUESTIONS.map((opt) => (
              <button key={opt.id} onClick={() => setQ(opt.id)}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all ${q === opt.id ? "text-emerald-400 bg-emerald-950/40" : "text-zinc-500 hover:text-zinc-300"}`}>
                {opt.label}
              </button>
            ))}
          </div>
        </nav>

        {q === "how" && <HowAnswer />}
        {q === "why" && <WhyAnswer />}
        {q === "what" && <WhatAnswer />}

        {/* Footer — calm, ambient context */}
        <footer className="mt-24 pt-8 border-t border-zinc-900 grid grid-cols-4 gap-8 text-[11px]">
          {[
            { l: "Win rate", v: "62%", h: "vs 54% last week" },
            { l: "Trades",   v: "47",  h: "vs 71" },
            { l: "Discipline", v: "78", h: "↑ 11" },
            { l: "Streak",   v: "4 days", h: "above target" },
          ].map((m) => (
            <div key={m.l}>
              <div className="text-zinc-500 uppercase tracking-wider text-[10px] mb-1">{m.l}</div>
              <div className="text-zinc-200 text-base font-medium tabular-nums">{m.v}</div>
              <div className="text-zinc-600 mt-0.5">{m.h}</div>
            </div>
          ))}
        </footer>
      </div>
    </div>
  );
}

function HowAnswer() {
  const max = Math.max(...DAILY_PNL.map(d => Math.abs(d.v)));
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.25em] text-zinc-600 mb-3">This week, you are</div>
      <h1 className="text-[112px] leading-[0.9] font-semibold tabular-nums tracking-tight text-emerald-400">
        +$4,217
      </h1>
      <p className="mt-6 text-2xl leading-snug text-zinc-200 font-light max-w-xl">
        Your <span className="text-emerald-400 font-normal">best week in 4 months</span>, mostly driven by
        <span className="text-zinc-50 font-normal"> Friday's BTC long</span>.
      </p>

      {/* Single supporting visual — daily P&L bars, oversized */}
      <div className="mt-16">
        <div className="flex items-end gap-3 h-44">
          {DAILY_PNL.map((d) => {
            const h = (Math.abs(d.v) / max) * 100;
            const isMax = d.v === Math.max(...DAILY_PNL.map(x => x.v));
            return (
              <div key={d.d} className="flex-1 flex flex-col items-center justify-end gap-2">
                <div className={`text-[11px] tabular-nums font-medium ${d.v >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                  {d.v >= 0 ? "+" : "−"}${Math.abs(d.v)}
                </div>
                <div className={`w-full rounded-sm transition-all ${d.v >= 0 ? (isMax ? "bg-emerald-400" : "bg-emerald-700") : "bg-rose-700"}`}
                  style={{ height: `${h}%` }} />
                <div className={`text-[11px] uppercase tracking-wider ${isMax ? "text-zinc-100 font-semibold" : "text-zinc-600"}`}>{d.d}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function WhyAnswer() {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.25em] text-zinc-600 mb-3">The reason is</div>
      <h1 className="text-[64px] leading-[1.05] font-light tracking-tight text-zinc-50 max-w-2xl">
        You held <span className="text-emerald-400 font-normal">winners 2.3× longer</span> than losers.
      </h1>
      <p className="mt-6 text-lg text-zinc-400 max-w-xl leading-relaxed">
        That ratio was 0.71× three weeks ago. You were cutting winners faster than losers — the most expensive habit in trading. Whatever you changed about your exits, this is it.
      </p>

      {/* Side-by-side comparison: before vs now */}
      <div className="mt-16 grid grid-cols-2 gap-6">
        <div className="bg-zinc-950 border border-zinc-900 rounded-xl p-6">
          <div className="text-[10px] uppercase tracking-wider text-zinc-600 mb-2">3 weeks ago</div>
          <div className="text-3xl font-semibold tabular-nums text-rose-400">0.71×</div>
          <div className="text-xs text-zinc-500 mt-2">Winners held 4.2 min · losers held 5.9 min</div>
          <div className="mt-4 h-2 rounded-full bg-zinc-900 overflow-hidden">
            <div className="h-full bg-rose-500/40" style={{ width: "30%" }} />
          </div>
        </div>
        <div className="bg-zinc-950 border border-emerald-900/50 rounded-xl p-6 ring-1 ring-emerald-900/30">
          <div className="text-[10px] uppercase tracking-wider text-emerald-500 mb-2">Now</div>
          <div className="text-3xl font-semibold tabular-nums text-emerald-400">2.31×</div>
          <div className="text-xs text-zinc-500 mt-2">Winners held 11.8 min · losers held 5.1 min</div>
          <div className="mt-4 h-2 rounded-full bg-zinc-900 overflow-hidden">
            <div className="h-full bg-emerald-400" style={{ width: "92%" }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function WhatAnswer() {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.25em] text-zinc-600 mb-3">The single move worth making</div>
      <h1 className="text-[56px] leading-[1.05] font-light tracking-tight text-zinc-50 max-w-3xl">
        Block all entries between <span className="text-amber-400 font-normal">10:30 — 11:45 on Tuesdays</span>.
      </h1>
      <p className="mt-6 text-lg text-zinc-400 max-w-xl leading-relaxed">
        Six straight Tuesdays of net loss. The pattern is sizing-based — same setups, smaller positions, more entries. Your Wednesday self has been paying for it.
      </p>

      {/* Single CTA card, oversized */}
      <div className="mt-16 bg-gradient-to-br from-amber-950/40 to-zinc-950 border border-amber-900/60 rounded-2xl p-8 max-w-2xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-amber-500 font-semibold">Suggested rule</div>
            <div className="text-xl text-zinc-100 font-medium mt-1">Tuesday morning lockout · 75 min</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Projected impact</div>
            <div className="text-2xl text-emerald-400 font-semibold tabular-nums">+$890 / mo</div>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="flex-1 py-3 rounded-lg bg-amber-400 text-zinc-950 font-semibold text-sm hover:bg-amber-300 transition-colors">
            Apply this rule
          </button>
          <button className="px-5 py-3 rounded-lg border border-zinc-800 text-zinc-400 hover:text-zinc-200 text-sm transition-colors">
            Show the trades
          </button>
          <button className="px-5 py-3 rounded-lg border border-zinc-800 text-zinc-400 hover:text-zinc-200 text-sm transition-colors">
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}
