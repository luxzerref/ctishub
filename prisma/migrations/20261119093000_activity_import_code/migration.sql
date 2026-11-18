-- Additive idempotency key for spreadsheet-imported activities.
-- Existing records remain unchanged (NULL importCode).
ALTER TABLE "ctis_activities" ADD COLUMN "importCode" TEXT;
CREATE UNIQUE INDEX "ctis_activities_importCode_key" ON "ctis_activities"("importCode");
