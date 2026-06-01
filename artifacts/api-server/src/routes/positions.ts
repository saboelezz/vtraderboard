import { Router, type IRouter } from "express";
import { db, tradesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { GetPositionsQueryParams, GetPositionsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/positions", async (req, res): Promise<void> => {
  const parsed = GetPositionsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { exchange, instrumentType } = parsed.data;

  const conditions = [eq(tradesTable.isOpen, true)];
  if (exchange) conditions.push(eq(tradesTable.exchange, exchange));
  if (instrumentType) conditions.push(eq(tradesTable.instrumentType, instrumentType));

  const openTrades = await db
    .select()
    .from(tradesTable)
    .where(and(...conditions));

  const positions = openTrades.map((t) => ({
    id: t.id,
    exchange: t.exchange,
    instrumentType: t.instrumentType,
    asset: t.asset,
    symbol: t.symbol,
    direction: t.direction,
    positionSize: t.positionSize,
    entryPrice: t.entryPrice,
    currentPrice: null,
    unrealizedPnl: null,
    unrealizedPnlPct: null,
    leverage: null,
    marginRatio: null,
    expiry: t.expiry ?? null,
    strikePrice: t.strikePrice ?? null,
    optionType: t.optionType ?? null,
    greeksAvailable: false,
    timestamp: t.timestamp.toISOString(),
  }));

  res.json(
    GetPositionsResponse.parse({
      positions,
      totalUnrealizedPnl: 0,
    })
  );
});

export default router;
