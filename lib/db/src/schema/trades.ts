import {
  pgTable,
  serial,
  text,
  timestamp,
  real,
  boolean,
  integer,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tradesTable = pgTable("trades", {
  id: serial("id").primaryKey(),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull().defaultNow(),
  exchange: text("exchange").notNull().default("manual"),
  instrumentType: text("instrument_type").notNull().default("spot"),
  asset: text("asset").notNull(),
  symbol: text("symbol").notNull(),
  direction: text("direction").notNull(),
  positionSize: real("position_size").notNull(),
  entryPrice: real("entry_price").notNull(),
  exitPrice: real("exit_price"),
  fees: real("fees").notNull().default(0),
  fundingRate: real("funding_rate"),
  realizedPnl: real("realized_pnl"),
  remarks: text("remarks"),
  leverage: real("leverage").notNull().default(1),
  marginUsed: real("margin_used"),
  isOpen: boolean("is_open").notNull().default(true),
  expiry: text("expiry"),
  strikePrice: real("strike_price"),
  optionType: text("option_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertTradeSchema = createInsertSchema(tradesTable).omit({ id: true, createdAt: true });
export type InsertTrade = z.infer<typeof insertTradeSchema>;
export type Trade = typeof tradesTable.$inferSelect;
