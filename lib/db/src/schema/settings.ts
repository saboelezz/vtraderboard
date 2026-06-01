import { pgTable, serial, text, real, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),
  language: text("language").notNull().default("en"),
  theme: text("theme").notNull().default("dark"),
  currency: text("currency").notNull().default("USD"),
  alertUnrealizedPnlThreshold: real("alert_unrealized_pnl_threshold"),
  alertFundingCostThreshold: real("alert_funding_cost_threshold"),
  privacyMode: boolean("privacy_mode").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({ id: true, updatedAt: true });
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
