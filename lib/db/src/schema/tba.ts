import {
  pgTable,
  serial,
  text,
  timestamp,
  boolean,
  integer,
} from "drizzle-orm/pg-core";
import { tradesTable } from "./trades";

export const tradeTagsTable = pgTable("trade_tags", {
  id: serial("id").primaryKey(),
  tradeId: integer("trade_id")
    .notNull()
    .references(() => tradesTable.id, { onDelete: "cascade" }),
  tag: text("tag").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TradeTag = typeof tradeTagsTable.$inferSelect;

export const dayNotesTable = pgTable("day_notes", {
  id: serial("id").primaryKey(),
  date: text("date").notNull().unique(),
  notes: text("notes"),
  emotionalState: text("emotional_state"),
  planFollowed: boolean("plan_followed"),
  sleepQuality: text("sleep_quality"),
  marketContext: text("market_context"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type DayNote = typeof dayNotesTable.$inferSelect;
