import { cn } from "@/lib/utils";
import { CheckCircle, XCircle, Clock, Zap, Star, Building2, AlertTriangle } from "lucide-react";

interface Feature {
  label: string;
  lite: boolean | "partial" | "soon";
  pro: boolean | "partial" | "soon";
  enterprise: boolean | "partial" | "soon";
  note?: string;
}

const FEATURES: { category: string; items: Feature[] }[] = [
  {
    category: "Data & Connections",
    items: [
      { label: "Account connections", lite: true, pro: true, enterprise: true, note: "Lite: 2 exchanges, Pro: unlimited" },
      { label: "Manual CSV import", lite: true, pro: true, enterprise: true },
      { label: "Binance, Bybit, OKX REST API", lite: true, pro: true, enterprise: true },
      { label: "Real-time price polling (30 s)", lite: true, pro: "soon", enterprise: "soon" },
      { label: "WebSocket streaming (1 s updates)", lite: false, pro: "soon", enterprise: "soon" },
      { label: "Tick-level historical data", lite: false, pro: false, enterprise: "soon" },
    ],
  },
  {
    category: "Portfolio & PnL",
    items: [
      { label: "Realized PnL tracking", lite: true, pro: true, enterprise: true },
      { label: "Unrealized PnL (open positions)", lite: true, pro: true, enterprise: true },
      { label: "Multi-exchange unified ledger", lite: true, pro: true, enterprise: true },
      { label: "Equity curve", lite: true, pro: true, enterprise: true },
      { label: "Daily PnL with fees & funding", lite: true, pro: true, enterprise: true },
    ],
  },
  {
    category: "Risk Management",
    items: [
      { label: "Drawdown metrics", lite: true, pro: true, enterprise: true },
      { label: "Sharpe & Sortino ratio", lite: true, pro: true, enterprise: true },
      { label: "VaR 95% (historical sim)", lite: true, pro: true, enterprise: true },
      { label: "Concentration risk", lite: true, pro: true, enterprise: true },
      { label: "Leverage exposure tracking", lite: true, pro: true, enterprise: true },
      { label: "Funding cost monitoring", lite: true, pro: true, enterprise: true },
      { label: "Liquidation heatmaps", lite: false, pro: "soon", enterprise: "soon" },
    ],
  },
  {
    category: "Behavioral Analytics",
    items: [
      { label: "Win/loss rate & R/R ratio", lite: true, pro: true, enterprise: true },
      { label: "Fee breakdown by exchange", lite: true, pro: true, enterprise: true },
      { label: "Behavioral AI insights", lite: "partial", pro: true, enterprise: true },
      { label: "Trading journal & emotion tags", lite: true, pro: true, enterprise: true },
      { label: "Peak-performance hour analysis", lite: true, pro: true, enterprise: true },
      { label: "Streak detection & alerts", lite: "partial", pro: true, enterprise: true },
    ],
  },
  {
    category: "Backtesting",
    items: [
      { label: "SMA crossover strategy", lite: false, pro: true, enterprise: true },
      { label: "RSI mean-reversion strategy", lite: false, pro: true, enterprise: true },
      { label: "Equity curve & drawdown view", lite: false, pro: true, enterprise: true },
      { label: "Sharpe, MAE, trade log", lite: false, pro: true, enterprise: true },
      { label: "Tick-level backtesting", lite: false, pro: false, enterprise: "soon" },
      { label: "Custom indicator sandbox", lite: false, pro: false, enterprise: "soon" },
    ],
  },
  {
    category: "AI & Recommendations",
    items: [
      { label: "Win rate & R/R insights", lite: true, pro: true, enterprise: true },
      { label: "Fee drag alerts", lite: true, pro: true, enterprise: true },
      { label: "Behavioral pattern detection", lite: "partial", pro: true, enterprise: true },
      { label: "Carry trade signals", lite: false, pro: true, enterprise: true },
      { label: "Position sizing AI", lite: false, pro: true, enterprise: true },
      { label: "GPT-powered trade summaries", lite: false, pro: "soon", enterprise: "soon" },
    ],
  },
  {
    category: "UX & Platform",
    items: [
      { label: "Light / Dark / High-Contrast themes", lite: true, pro: true, enterprise: true },
      { label: "English, Spanish, Arabic (RTL)", lite: true, pro: true, enterprise: true },
      { label: "Privacy mode (blur balances)", lite: true, pro: true, enterprise: true },
      { label: "Responsive web app", lite: true, pro: true, enterprise: true },
      { label: "Customizable dashboard widgets", lite: false, pro: "soon", enterprise: "soon" },
      { label: "Native mobile app (iOS/Android)", lite: false, pro: "soon", enterprise: "soon" },
      { label: "API key encryption (local)", lite: true, pro: true, enterprise: true },
      { label: "Data export & deletion", lite: true, pro: true, enterprise: true },
    ],
  },
];

const TIERS = [
  {
    id: "lite",
    label: "Lite",
    icon: Zap,
    price: "Free",
    period: "forever",
    color: "text-muted-foreground",
    borderClass: "border-border",
    bgClass: "",
    desc: "Core portfolio tracking, PnL analysis, behavioral insights, and risk metrics for individual traders.",
    highlight: false,
  },
  {
    id: "pro",
    label: "Pro",
    icon: Star,
    price: "$29",
    period: "/month",
    color: "text-primary",
    borderClass: "border-primary/50",
    bgClass: "bg-primary/5",
    desc: "Full analytics suite, backtesting, AI recommendations, and advanced behavioral coaching. For serious active traders.",
    highlight: true,
  },
  {
    id: "enterprise",
    label: "Enterprise / HFT",
    icon: Building2,
    price: "Contact us",
    period: "",
    color: "text-muted-foreground",
    borderClass: "border-border",
    bgClass: "",
    desc: "Ultra-low-latency feeds, co-location integrations, and institutional-grade infrastructure.",
    highlight: false,
  },
];

function FeatureStatus({ val }: { val: boolean | "partial" | "soon" }) {
  if (val === true) return <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" />;
  if (val === false) return <XCircle className="w-4 h-4 text-muted-foreground/40 mx-auto" />;
  if (val === "soon") return <Clock className="w-4 h-4 text-amber-400 mx-auto" />;
  return <div className="w-4 h-4 rounded-full border-2 border-amber-400/50 mx-auto" />;
}

export default function Plans() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pricing Tiers</h1>
        <p className="text-muted-foreground text-sm mt-1">
          TraderBoard is currently free to use. This page shows what each tier includes as the platform grows.
        </p>
      </div>

      {/* Tier cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {TIERS.map((tier) => {
          const Icon = tier.icon;
          return (
            <div
              key={tier.id}
              className={cn("border rounded-2xl p-6 relative", tier.borderClass, tier.bgClass, tier.highlight && "shadow-lg shadow-primary/10")}
            >
              {tier.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-full">
                    Most Popular
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2 mb-3">
                <Icon className={cn("w-5 h-5", tier.color)} />
                <span className={cn("font-bold text-lg", tier.color)}>{tier.label}</span>
              </div>
              <div className="mb-3">
                <span className={cn("text-3xl font-black", tier.color)}>{tier.price}</span>
                <span className="text-muted-foreground text-sm">{tier.period}</span>
              </div>
              <p className="text-sm text-muted-foreground">{tier.desc}</p>
              {tier.id === "enterprise" && (
                <div className="mt-3 flex items-center gap-1.5 text-xs text-amber-400">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Professional infrastructure required</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5"><CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> Available</div>
        <div className="flex items-center gap-1.5"><XCircle className="w-3.5 h-3.5 text-muted-foreground/40" /> Not included</div>
        <div className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-amber-400" /> Coming Soon</div>
        <div className="flex items-center gap-1.5"><div className="w-3.5 h-3.5 rounded-full border-2 border-amber-400/50" /> Partial</div>
      </div>

      {/* Feature table */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-start px-5 py-4 text-sm font-semibold w-1/2">Feature</th>
                {TIERS.map((tier) => {
                  const Icon = tier.icon;
                  return (
                    <th key={tier.id} className="px-4 py-4 text-center w-[16%]">
                      <div className="flex flex-col items-center gap-1">
                        <Icon className={cn("w-4 h-4", tier.color)} />
                        <span className={cn("text-xs font-bold", tier.color)}>{tier.label}</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {FEATURES.map((section) => (
                <>
                  <tr key={section.category} className="bg-muted/20">
                    <td colSpan={4} className="px-5 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      {section.category}
                    </td>
                  </tr>
                  {section.items.map((feature) => (
                    <tr key={feature.label} className="border-b border-border/50 hover:bg-accent/20 transition-colors">
                      <td className="px-5 py-3">
                        <div className="text-sm">{feature.label}</div>
                        {feature.note && <div className="text-xs text-muted-foreground mt-0.5">{feature.note}</div>}
                      </td>
                      <td className="px-4 py-3 text-center"><FeatureStatus val={feature.lite} /></td>
                      <td className="px-4 py-3 text-center"><FeatureStatus val={feature.pro} /></td>
                      <td className="px-4 py-3 text-center"><FeatureStatus val={feature.enterprise} /></td>
                    </tr>
                  ))}
                </>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Disclaimers */}
      <div className="space-y-2">
        <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-400/20 bg-amber-400/5 text-xs text-muted-foreground">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            All AI-driven suggestions are <strong className="text-foreground">educational only</strong> and do not constitute regulated financial advice. Always conduct your own research before trading.
          </span>
        </div>
        <div className="flex items-start gap-2 p-3 rounded-xl border border-border text-xs text-muted-foreground">
          <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Your API keys and trade data are stored locally and <strong className="text-foreground">never transmitted to external servers</strong>. Privacy is a core design principle.
          </span>
        </div>
      </div>
    </div>
  );
}
