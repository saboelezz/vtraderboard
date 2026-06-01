import { useState, useEffect } from "react";

// HYPOTHESIS: Pro traders want maximum density and continuous monitoring,
// not "insights." The dashboard is a Bloomberg-terminal-style cockpit:
// every pixel earns its place, nothing hidden, monospace, ticker tape, blinks.

const TICKER = [
  { sym: "BTC",  px: 67_842, ch: 1.24 },
  { sym: "ETH",  px: 3_412,  ch: -0.61 },
  { sym: "SOL",  px: 198.4,  ch: 4.11 },
  { sym: "BNB",  px: 612,    ch: 0.18 },
  { sym: "XRP",  px: 0.612,  ch: -1.92 },
  { sym: "DOGE", px: 0.182,  ch: 8.45 },
  { sym: "AVAX", px: 41.2,   ch: -2.10 },
  { sym: "LINK", px: 18.74,  ch: 0.92 },
  { sym: "TON",  px: 7.24,   ch: 3.10 },
  { sym: "SUI",  px: 1.84,   ch: -0.41 },
];

const POSITIONS = [
  { sym: "BTC-PERP", side: "LONG",  qty: 0.42,  entry: 66_540, mark: 67_842, pnl: 547,  fund: -2.1 },
  { sym: "ETH-PERP", side: "SHORT", qty: 4.20,  entry: 3_488,  mark: 3_412, pnl: 319,  fund: 1.4 },
  { sym: "SOL-USDT", side: "LONG",  qty: 28.0,  entry: 188.2,  mark: 198.4, pnl: 285,  fund: null },
  { sym: "AVAX-PERP", side: "LONG", qty: 50.0,  entry: 43.4,   mark: 41.2,  pnl: -110, fund: -0.8 },
  { sym: "LINK-USDT", side: "LONG", qty: 80.0,  entry: 18.10,  mark: 18.74, pnl: 51,   fund: null },
];

const FILLS = [
  { t: "16:55:12", side: "S", sym: "BTC-PERP", px: 67_842, qty: 0.10, pnl: 124 },
  { t: "16:42:08", side: "B", sym: "DOGE-USDT", px: 0.181, qty: 5_000, pnl: null },
  { t: "16:20:55", side: "S", sym: "ETH-PERP", px: 3_414, qty: 1.20, pnl: 87 },
  { t: "15:58:30", side: "S", sym: "SOL-USDT", px: 198.1, qty: 8.0, pnl: 80 },
  { t: "15:31:12", side: "B", sym: "BTC-PERP", px: 67_540, qty: 0.10, pnl: null },
  { t: "14:12:44", side: "S", sym: "AVAX-PERP", px: 41.8, qty: 25.0, pnl: -55 },
  { t: "13:48:01", side: "B", sym: "LINK-USDT", px: 18.55, qty: 40.0, pnl: null },
  { t: "12:20:30", side: "S", sym: "ETH-PERP", px: 3_421, qty: 1.00, pnl: 23 },
];

const BEHAVIOR = [
  { k: "Discipline",   v: 78, max: 100, color: "#22d3ee" },
  { k: "Stop Adher.",  v: 92, max: 100, color: "#22d3ee" },
  { k: "Sizing Var.",  v: 24, max: 100, color: "#fbbf24", inv: true },
  { k: "Hold Wins",    v: 81, max: 100, color: "#22d3ee" },
  { k: "FOMO Index",   v: 36, max: 100, color: "#fbbf24", inv: true },
  { k: "Revenge Risk", v: 18, max: 100, color: "#22d3ee", inv: true },
];

// build a curve once
const PNL_POINTS = (() => {
  const n = 80;
  const pts: number[] = [];
  let v = 0;
  for (let i = 0; i < n; i++) { v += (Math.sin(i / 4) * 80) + (Math.random() * 60 - 25); pts.push(v); }
  return pts;
})();

function PnlSparkBig() {
  const w = 380, h = 80;
  const max = Math.max(...PNL_POINTS), min = Math.min(...PNL_POINTS);
  const norm = (v: number) => h - ((v - min) / (max - min)) * (h - 6) - 3;
  const step = w / (PNL_POINTS.length - 1);
  const path = PNL_POINTS.map((p, i) => `${i === 0 ? "M" : "L"} ${i * step} ${norm(p)}`).join(" ");
  const area = path + ` L ${w} ${h} L 0 ${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-20">
      <defs>
        <linearGradient id="pnlg" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#pnlg)" />
      <path d={path} fill="none" stroke="#22d3ee" strokeWidth="1.4" />
    </svg>
  );
}

export function ProCockpit() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);

  return (
    <div className="min-h-screen bg-black text-[#d4d4d4] font-mono text-[11px] leading-tight"
      style={{ fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace" }}>

      {/* TOP STATUS BAR */}
      <div className="bg-zinc-950 border-b border-zinc-900 px-3 py-1 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-amber-400 font-bold">TBA-COCKPIT v2.4</span>
          <span className="text-zinc-600">|</span>
          <span><span className="text-zinc-500">SESSION</span> <span className="text-emerald-400">LIVE</span></span>
          <span><span className="text-zinc-500">USR</span> <span className="text-cyan-400">trader_x</span></span>
          <span><span className="text-zinc-500">ACCT</span> <span className="text-cyan-400">$24,847.12</span></span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-zinc-500">{now.toISOString().slice(11, 19)} UTC</span>
          <span><span className="text-emerald-400 inline-block h-1.5 w-1.5 rounded-full mr-1 align-middle animate-pulse" />FEED 23ms</span>
        </div>
      </div>

      {/* TICKER TAPE */}
      <div className="bg-zinc-950 border-b border-zinc-900 overflow-hidden">
        <div className="flex gap-6 px-3 py-1 whitespace-nowrap animate-[scroll_40s_linear_infinite]">
          {[...TICKER, ...TICKER].map((t, i) => (
            <span key={i} className="flex gap-2">
              <span className="text-zinc-400">{t.sym}</span>
              <span className="text-zinc-200 tabular-nums">{t.px.toLocaleString()}</span>
              <span className={`tabular-nums ${t.ch >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {t.ch >= 0 ? "▲" : "▼"}{Math.abs(t.ch).toFixed(2)}%
              </span>
            </span>
          ))}
        </div>
        <style>{`@keyframes scroll{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}`}</style>
      </div>

      {/* GRID — 12 col x ~5 row */}
      <div className="grid grid-cols-12 gap-px bg-zinc-900 p-px">

        {/* P&L curve big — 8 cols */}
        <div className="col-span-8 bg-black p-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-zinc-500 uppercase tracking-wider">[F1] Live P&L · Intraday</span>
            <div className="flex gap-3 tabular-nums">
              <span><span className="text-zinc-500">SESSION</span> <span className="text-emerald-400 font-bold">+$1,247.42</span></span>
              <span><span className="text-zinc-500">UNREAL</span> <span className="text-emerald-400">+$1,092.18</span></span>
              <span><span className="text-zinc-500">REAL</span> <span className="text-emerald-400">+$155.24</span></span>
              <span><span className="text-zinc-500">FEES</span> <span className="text-amber-400">−$28.40</span></span>
            </div>
          </div>
          <PnlSparkBig />
          <div className="flex justify-between text-zinc-700 mt-0.5">
            <span>09:30</span><span>11:00</span><span>13:00</span><span>15:00</span><span>17:00</span>
          </div>
        </div>

        {/* Account state — 4 cols */}
        <div className="col-span-4 bg-black p-2.5 space-y-1.5">
          <div className="text-zinc-500 uppercase tracking-wider mb-1">[F2] Account · Risk</div>
          {[
            ["EQUITY",      "$24,847.12", "text-zinc-100"],
            ["MARGIN USED", "$8,420.55",  "text-amber-400"],
            ["BUYING POW",  "$48,510.14", "text-cyan-400"],
            ["DAILY VAR",   "$1,124 (4.5%)", "text-zinc-300"],
            ["MAX DD WK",   "−$890",      "text-rose-400"],
            ["LEVERAGE",    "1.7×",       "text-amber-400"],
            ["LIQ DIST",    "−42.1% BTC", "text-rose-400"],
          ].map(([l, v, c]) => (
            <div key={l} className="flex justify-between border-b border-zinc-900/50 pb-0.5">
              <span className="text-zinc-500">{l}</span><span className={`tabular-nums ${c}`}>{v}</span>
            </div>
          ))}
        </div>

        {/* Positions table — 8 cols */}
        <div className="col-span-8 bg-black p-2.5">
          <div className="text-zinc-500 uppercase tracking-wider mb-1.5">[F3] Open Positions ({POSITIONS.length})</div>
          <table className="w-full">
            <thead>
              <tr className="text-zinc-600 text-[10px] uppercase border-b border-zinc-900">
                <th className="text-left font-normal py-1">SYM</th>
                <th className="text-left font-normal">SIDE</th>
                <th className="text-right font-normal">QTY</th>
                <th className="text-right font-normal">ENTRY</th>
                <th className="text-right font-normal">MARK</th>
                <th className="text-right font-normal">P&L</th>
                <th className="text-right font-normal">FUND</th>
                <th className="text-right font-normal">ACT</th>
              </tr>
            </thead>
            <tbody>
              {POSITIONS.map((p) => (
                <tr key={p.sym} className="border-b border-zinc-900/50 hover:bg-zinc-950">
                  <td className="text-cyan-400 py-0.5">{p.sym}</td>
                  <td className={p.side === "LONG" ? "text-emerald-400" : "text-rose-400"}>{p.side}</td>
                  <td className="text-right tabular-nums">{p.qty}</td>
                  <td className="text-right tabular-nums text-zinc-400">{p.entry.toLocaleString()}</td>
                  <td className="text-right tabular-nums text-zinc-200">{p.mark.toLocaleString()}</td>
                  <td className={`text-right tabular-nums font-bold ${p.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{p.pnl >= 0 ? "+" : ""}{p.pnl}</td>
                  <td className={`text-right tabular-nums ${p.fund == null ? "text-zinc-700" : p.fund >= 0 ? "text-emerald-500/70" : "text-amber-500/70"}`}>
                    {p.fund == null ? "—" : (p.fund >= 0 ? "+" : "") + p.fund.toFixed(1)}
                  </td>
                  <td className="text-right">
                    <span className="text-rose-500 hover:underline cursor-pointer">×</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Behavior bars — 4 cols */}
        <div className="col-span-4 bg-black p-2.5">
          <div className="text-zinc-500 uppercase tracking-wider mb-1.5">[F4] Behavior Telemetry</div>
          <div className="space-y-1.5">
            {BEHAVIOR.map((b) => (
              <div key={b.k}>
                <div className="flex justify-between mb-0.5">
                  <span className="text-zinc-400">{b.k}</span>
                  <span className="tabular-nums text-zinc-200">{b.v}</span>
                </div>
                <div className="h-1.5 bg-zinc-900 overflow-hidden">
                  <div className="h-full" style={{ width: `${b.v}%`, backgroundColor: b.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Fills tape — 8 cols */}
        <div className="col-span-8 bg-black p-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-zinc-500 uppercase tracking-wider">[F5] Fills · Last 8</span>
            <span className="text-zinc-700 text-[10px]">SCROLL ↓ for full history</span>
          </div>
          <table className="w-full">
            <thead>
              <tr className="text-zinc-600 text-[10px] uppercase border-b border-zinc-900">
                <th className="text-left font-normal">TIME</th>
                <th className="text-left font-normal">S</th>
                <th className="text-left font-normal">SYM</th>
                <th className="text-right font-normal">PX</th>
                <th className="text-right font-normal">QTY</th>
                <th className="text-right font-normal">REALIZED</th>
              </tr>
            </thead>
            <tbody>
              {FILLS.map((f, i) => (
                <tr key={i} className="border-b border-zinc-900/30">
                  <td className="text-zinc-500 tabular-nums py-0.5">{f.t}</td>
                  <td className={f.side === "B" ? "text-emerald-400" : "text-rose-400"}>{f.side}</td>
                  <td className="text-cyan-400">{f.sym}</td>
                  <td className="text-right tabular-nums text-zinc-300">{f.px.toLocaleString()}</td>
                  <td className="text-right tabular-nums text-zinc-400">{f.qty}</td>
                  <td className={`text-right tabular-nums ${f.pnl == null ? "text-zinc-700" : f.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {f.pnl == null ? "—" : (f.pnl >= 0 ? "+" : "") + "$" + f.pnl}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Alerts feed — 4 cols */}
        <div className="col-span-4 bg-black p-2.5">
          <div className="text-zinc-500 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span>[F6] Alerts · 3 active</span>
            <span className="text-rose-400 animate-pulse">●</span>
          </div>
          <div className="space-y-1.5">
            <div className="border-l-2 border-rose-500 pl-2">
              <div className="text-rose-400">REVENGE RISK</div>
              <div className="text-zinc-500 text-[10px]">3 entries in 18m post-loss · oversized 2/3</div>
            </div>
            <div className="border-l-2 border-amber-500 pl-2">
              <div className="text-amber-400">FUNDING DRAG</div>
              <div className="text-zinc-500 text-[10px]">BTC-PERP −2.1bp · est −$8/8h</div>
            </div>
            <div className="border-l-2 border-cyan-500 pl-2">
              <div className="text-cyan-400">SETUP PATTERN</div>
              <div className="text-zinc-500 text-[10px]">SOL retest forming · 94% match</div>
            </div>
            <div className="border-l-2 border-zinc-700 pl-2 opacity-60">
              <div className="text-zinc-500">F&G COMPOSITE</div>
              <div className="text-zinc-600 text-[10px]">62 · GREED · ↑3 dod</div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM COMMAND BAR */}
      <div className="bg-zinc-950 border-t border-zinc-900 px-3 py-1 flex items-center justify-between">
        <div className="flex gap-3">
          {[["F1","P&L"],["F2","ACCT"],["F3","POS"],["F4","BHV"],["F5","FILLS"],["F6","ALRT"],["F7","NEWS"],["F8","HEAT"],["F9","RISK"]].map(([k,l]) => (
            <span key={k}><span className="text-amber-400">{k}</span> <span className="text-zinc-500">{l}</span></span>
          ))}
        </div>
        <div className="flex gap-3">
          <span className="text-zinc-600">CMD →</span>
          <span className="text-emerald-400">ready_</span>
        </div>
      </div>
    </div>
  );
}
