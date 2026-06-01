import { Router, type IRouter } from "express";
import { db, tradesTable, settingsTable } from "@workspace/db";
import { desc } from "drizzle-orm";

const router: IRouter = Router();

const startTime = Date.now();

router.get("/diagnostics", async (_req, res): Promise<void> => {
  const uptimeMs = Date.now() - startTime;

  // DB latency
  const dbStart = Date.now();
  let dbStatus: "ok" | "error" = "ok";
  let dbLatencyMs: number | null = null;
  let lastTradeAt: string | null = null;
  try {
    const [lastTrade] = await db.select().from(tradesTable).orderBy(desc(tradesTable.timestamp)).limit(1);
    dbLatencyMs = Date.now() - dbStart;
    lastTradeAt = lastTrade ? lastTrade.timestamp.toISOString() : null;
  } catch {
    dbStatus = "error";
    dbLatencyMs = Date.now() - dbStart;
  }

  // Exchange ping latencies
  async function ping(url: string): Promise<{ ok: boolean; latencyMs: number | null }> {
    const start = Date.now();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
      return { ok: r.ok, latencyMs: Date.now() - start };
    } catch {
      return { ok: false, latencyMs: null };
    }
  }

  const [binance, bybit, okx] = await Promise.all([
    ping("https://api.binance.com/api/v3/ping"),
    ping("https://api.bybit.com/v5/market/time"),
    ping("https://www.okx.com/api/v5/public/time"),
  ]);

  // Memory usage
  const mem = process.memoryUsage();

  res.json({
    server: {
      uptimeMs,
      uptimeHuman: formatUptime(uptimeMs),
      nodeVersion: process.version,
      memoryUsedMb: Math.round(mem.rss / 1024 / 1024),
      memoryHeapMb: Math.round(mem.heapUsed / 1024 / 1024),
      checkedAt: new Date().toISOString(),
    },
    database: {
      status: dbStatus,
      latencyMs: dbLatencyMs,
      lastTradeAt,
    },
    exchanges: [
      {
        name: "Binance",
        endpoint: "api.binance.com",
        status: binance.ok ? "online" : "offline",
        latencyMs: binance.latencyMs,
        dataType: "Spot + Futures (public)",
      },
      {
        name: "Bybit",
        endpoint: "api.bybit.com",
        status: bybit.ok ? "online" : "offline",
        latencyMs: bybit.latencyMs,
        dataType: "Spot + Futures (public)",
      },
      {
        name: "OKX",
        endpoint: "www.okx.com",
        status: okx.ok ? "online" : "offline",
        latencyMs: okx.latencyMs,
        dataType: "Spot + Futures (public)",
      },
    ],
    dataQuality: [
      {
        metric: "WebSocket Feeds",
        status: "planned",
        note: "Currently using REST polling (10–30s). WebSocket streaming is on the Pro roadmap.",
      },
      {
        metric: "Order Book Depth",
        status: "limited",
        note: "Top-of-book only via public API. Full depth requires Pro tier.",
      },
      {
        metric: "Options Greeks",
        status: "unavailable",
        note: "Requires paid data subscription. Marked as Coming Soon.",
      },
      {
        metric: "Liquidation Maps",
        status: "unavailable",
        note: "Requires premium data provider. Enterprise feature.",
      },
      {
        metric: "Funding Rate History",
        status: "available",
        note: "Stored per trade in the local database.",
      },
    ],
  });
});

function formatUptime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export default router;
