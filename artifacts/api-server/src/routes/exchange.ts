import { Router, type IRouter } from "express";
import { GetExchangePricesQueryParams, GetExchangePricesResponse, GetExchangeStatusResponse } from "@workspace/api-zod";

const router: IRouter = Router();

// Binance public API — no auth needed for ticker data
async function fetchBinancePrice(symbol: string): Promise<{ price: number; change24h: number; change24hPct: number; volume24h: number } | null> {
  try {
    const resp = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}USDT`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const data = await resp.json() as { lastPrice: string; priceChange: string; priceChangePercent: string; quoteVolume: string };
    return {
      price: parseFloat(data.lastPrice),
      change24h: parseFloat(data.priceChange),
      change24hPct: parseFloat(data.priceChangePercent),
      volume24h: parseFloat(data.quoteVolume),
    };
  } catch {
    return null;
  }
}

// Bybit public API
async function fetchBybitPrice(symbol: string): Promise<{ price: number; change24h: number; change24hPct: number; volume24h: number } | null> {
  try {
    const resp = await fetch(`https://api.bybit.com/v5/market/tickers?category=spot&symbol=${symbol}USDT`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const data = await resp.json() as { result?: { list?: Array<{ lastPrice: string; price24hPcnt: string; volume24h: string; prevPrice24h: string }> } };
    const item = data.result?.list?.[0];
    if (!item) return null;
    const price = parseFloat(item.lastPrice);
    const prevPrice = parseFloat(item.prevPrice24h);
    return {
      price,
      change24h: price - prevPrice,
      change24hPct: parseFloat(item.price24hPcnt) * 100,
      volume24h: parseFloat(item.volume24h) * price,
    };
  } catch {
    return null;
  }
}

router.get("/exchange/prices", async (req, res): Promise<void> => {
  const parsed = GetExchangePricesQueryParams.safeParse(req.query);
  const symbolsParam = parsed.success ? parsed.data.symbols : undefined;
  const symbols = symbolsParam ? symbolsParam.split(",").map((s) => s.trim().toUpperCase()) : ["BTC", "ETH", "SOL", "BNB", "XRP"];

  const prices: {
    symbol: string;
    price: number;
    change24h: number;
    change24hPct: number;
    volume24h: number;
    exchange: string;
    updatedAt: string;
  }[] = [];

  const now = new Date().toISOString();

  await Promise.all(
    symbols.map(async (sym) => {
      // Try Binance first, fallback to Bybit
      let data = await fetchBinancePrice(sym);
      let exchange = "binance";
      if (!data) {
        data = await fetchBybitPrice(sym);
        exchange = "bybit";
      }
      if (data) {
        prices.push({
          symbol: sym,
          ...data,
          exchange,
          updatedAt: now,
        });
      }
    })
  );

  res.json(GetExchangePricesResponse.parse({ prices }));
});

async function checkExchangeHealth(url: string, timeout = 4000): Promise<{ ok: boolean; latencyMs: number | null }> {
  const start = Date.now();
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    const latencyMs = Date.now() - start;
    return { ok: resp.ok, latencyMs };
  } catch {
    return { ok: false, latencyMs: null };
  }
}

router.get("/exchange/status", async (_req, res): Promise<void> => {
  const now = new Date().toISOString();

  const [binanceResult, bybitResult, okxResult] = await Promise.all([
    checkExchangeHealth("https://api.binance.com/api/v3/ping"),
    checkExchangeHealth("https://api.bybit.com/v5/market/time"),
    checkExchangeHealth("https://www.okx.com/api/v5/public/time"),
  ]);

  const statuses = [
    {
      exchange: "binance" as const,
      status: binanceResult.ok ? ("online" as const) : ("offline" as const),
      latencyMs: binanceResult.latencyMs,
      lastChecked: now,
      spotAvailable: binanceResult.ok,
      futuresAvailable: binanceResult.ok,
      optionsAvailable: false,
      note: binanceResult.ok ? null : "Could not reach Binance API",
    },
    {
      exchange: "bybit" as const,
      status: bybitResult.ok ? ("online" as const) : ("offline" as const),
      latencyMs: bybitResult.latencyMs,
      lastChecked: now,
      spotAvailable: bybitResult.ok,
      futuresAvailable: bybitResult.ok,
      optionsAvailable: false,
      note: bybitResult.ok ? null : "Could not reach Bybit API",
    },
    {
      exchange: "okx" as const,
      status: okxResult.ok ? ("online" as const) : ("offline" as const),
      latencyMs: okxResult.latencyMs,
      lastChecked: now,
      spotAvailable: okxResult.ok,
      futuresAvailable: okxResult.ok,
      optionsAvailable: false,
      note: okxResult.ok ? null : "Could not reach OKX API. Options Greeks require paid data.",
    },
  ];

  res.json(GetExchangeStatusResponse.parse({ statuses, checkedAt: now }));
});

export default router;
