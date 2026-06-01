import { Router, type IRouter } from "express";
import { db, settingsTable } from "@workspace/db";
import { GetSettingsResponse, UpdateSettingsBody, UpdateSettingsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

async function getOrCreateSettings() {
  const existing = await db.select().from(settingsTable).limit(1);
  if (existing.length > 0) return existing[0];
  const [created] = await db.insert(settingsTable).values({}).returning();
  return created;
}

router.get("/settings", async (_req, res): Promise<void> => {
  const settings = await getOrCreateSettings();
  res.json(
    GetSettingsResponse.parse({
      language: settings.language,
      theme: settings.theme,
      currency: settings.currency,
      alertUnrealizedPnlThreshold: settings.alertUnrealizedPnlThreshold ?? null,
      alertFundingCostThreshold: settings.alertFundingCostThreshold ?? null,
      privacyMode: settings.privacyMode,
    })
  );
});

router.put("/settings", async (req, res): Promise<void> => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const settings = await getOrCreateSettings();
  const [updated] = await db
    .update(settingsTable)
    .set({
      ...parsed.data,
      alertUnrealizedPnlThreshold: parsed.data.alertUnrealizedPnlThreshold ?? null,
      alertFundingCostThreshold: parsed.data.alertFundingCostThreshold ?? null,
    })
    .returning();

  res.json(
    UpdateSettingsResponse.parse({
      language: updated.language,
      theme: updated.theme,
      currency: updated.currency,
      alertUnrealizedPnlThreshold: updated.alertUnrealizedPnlThreshold ?? null,
      alertFundingCostThreshold: updated.alertFundingCostThreshold ?? null,
      privacyMode: updated.privacyMode,
    })
  );
});

export default router;
