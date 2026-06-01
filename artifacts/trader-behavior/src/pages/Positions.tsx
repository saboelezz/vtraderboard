import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { AlertCircle, Layers } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface Position {
  id: number;
  exchange: string;
  instrumentType: string;
  asset: string;
  symbol: string;
  direction: string;
  positionSize: string;
  entryPrice: number;
  currentPrice: number | null;
  unrealizedPnl: number | null;
  unrealizedPnlPct: number | null;
  leverage: number | null;
  marginRatio: number | null;
  expiry: string | null;
  strikePrice: number | null;
}

interface PositionsResponse {
  positions: Position[];
  totalUnrealizedPnl: number;
}

function fmt(n: number | null | undefined, prefix = "$") {
  if (n == null) return "—";
  const abs = Math.abs(n).toFixed(2);
  return `${n < 0 ? "-" : ""}${prefix}${abs}`;
}

function pnlColor(v: number | null) {
  if (v == null) return "text-muted-foreground";
  return v >= 0 ? "text-emerald-400" : "text-red-400";
}

function pnlBg(v: number | null) {
  if (v == null) return "bg-muted/30 text-muted-foreground";
  return v >= 0 ? "bg-emerald-400/10 text-emerald-400" : "bg-red-400/10 text-red-400";
}

function PositionCard({ pos }: { pos: Position }) {
  return (
    <div
      className="bg-card border border-border rounded-xl p-4 hover:border-primary/30 transition-colors"
      data-testid={`position-${pos.id}`}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="font-mono font-bold text-sm">{pos.symbol}</div>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground capitalize">
              {pos.exchange}
            </span>
            <span
              className={cn(
                "text-xs px-2 py-0.5 rounded-full font-medium capitalize",
                pos.direction.includes("long") || pos.direction === "buy"
                  ? "bg-emerald-400/10 text-emerald-400"
                  : "bg-red-400/10 text-red-400"
              )}
            >
              {pos.direction.replace(/_/g, " ")}
            </span>
          </div>
        </div>
        {pos.unrealizedPnl != null && (
          <span className={cn("text-sm font-bold font-mono px-2 py-1 rounded-lg", pnlBg(pos.unrealizedPnl))}>
            {fmt(pos.unrealizedPnl)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <div className="text-muted-foreground">Size</div>
          <div className="font-mono font-semibold">{pos.positionSize}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Entry Price</div>
          <div className="font-mono font-semibold">{fmt(pos.entryPrice)}</div>
        </div>
        {pos.currentPrice != null && (
          <div>
            <div className="text-muted-foreground">Current Price</div>
            <div className="font-mono font-semibold">{fmt(pos.currentPrice)}</div>
          </div>
        )}
        {pos.unrealizedPnlPct != null && (
          <div>
            <div className="text-muted-foreground">Change</div>
            <div className={cn("font-mono font-semibold", pnlColor(pos.unrealizedPnlPct))}>
              {pos.unrealizedPnlPct > 0 ? "+" : ""}
              {pos.unrealizedPnlPct.toFixed(2)}%
            </div>
          </div>
        )}
        {pos.leverage != null && (
          <div>
            <div className="text-muted-foreground">Leverage</div>
            <div className="font-mono font-semibold">{pos.leverage}x</div>
          </div>
        )}
        {pos.expiry && (
          <div>
            <div className="text-muted-foreground">Expiry</div>
            <div className="font-mono font-semibold">{pos.expiry}</div>
          </div>
        )}
        {pos.strikePrice != null && (
          <div>
            <div className="text-muted-foreground">Strike</div>
            <div className="font-mono font-semibold">{fmt(pos.strikePrice)}</div>
          </div>
        )}
      </div>

      {pos.instrumentType === "options" && (
        <div className="mt-3 pt-3 border-t border-border">
          <div className="flex items-center gap-2 text-xs text-amber-400">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Greeks: Coming Soon</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Section({ title, items }: { title: string; items: Position[] }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <div className="text-sm text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">
          No open {title.toLowerCase()} positions
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {items.map((p) => (
            <PositionCard key={p.id} pos={p} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Positions() {
  const { data, isLoading } = useQuery<PositionsResponse>({
    queryKey: ["positions"],
    queryFn: async () => {
      const r = await fetch("/api/positions");
      if (!r.ok) throw new Error("Failed to load positions");
      return r.json();
    },
    refetchInterval: 30000,
  });

  const positions = data?.positions ?? [];
  const spot = positions.filter((p) => p.instrumentType === "spot");
  const futures = positions.filter((p) => p.instrumentType === "futures");
  const options = positions.filter((p) => p.instrumentType === "options");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Open Positions</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Live open trades across all connected exchanges. Refreshes every 30 s.
          </p>
        </div>
        {data && (
          <div className="text-sm text-muted-foreground">
            Unrealized PnL:{" "}
            <span className={cn("font-bold font-mono", pnlColor(data.totalUnrealizedPnl))}>
              {fmt(data.totalUnrealizedPnl)}
            </span>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      ) : positions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 border border-dashed border-border rounded-xl text-muted-foreground gap-3">
          <Layers className="w-10 h-10 opacity-40" />
          <p className="text-sm">No open positions found.</p>
          <p className="text-xs opacity-70">Import trades and mark them as open to see them here.</p>
        </div>
      ) : (
        <div className="space-y-8">
          <Section title="Spot" items={spot} />
          <Section title="Futures" items={futures} />
          <Section title="Options" items={options} />
        </div>
      )}
    </div>
  );
}
