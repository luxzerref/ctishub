-- Additive migration. Never infer the party owning a legacy number or
-- assume a missing expiry date means unlimited validity.
BEGIN;
ALTER TABLE "stakeholder_ndas"
  ADD COLUMN "bssnNumber" TEXT,
  ADD COLUMN "stakeholderNumber" TEXT,
  ADD COLUMN "bssnSignerName" TEXT,
  ADD COLUMN "bssnSignerTitle" TEXT,
  ADD COLUMN "stakeholderSignerName" TEXT,
  ADD COLUMN "stakeholderSignerTitle" TEXT,
  ADD COLUMN "validityType" TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN "documentId" TEXT;
UPDATE "stakeholder_ndas" SET "validityType" = 'fixed' WHERE "expiresAt" IS NOT NULL;
CREATE UNIQUE INDEX "stakeholder_ndas_stakeholderId_bssnNumber_key" ON "stakeholder_ndas"("stakeholderId", "bssnNumber");
CREATE UNIQUE INDEX "stakeholder_ndas_stakeholderId_stakeholderNumber_key" ON "stakeholder_ndas"("stakeholderId", "stakeholderNumber");
CREATE UNIQUE INDEX "stakeholder_ndas_documentId_stakeholderId_key" ON "stakeholder_ndas"("documentId", "stakeholderId");
ALTER TABLE "stakeholder_ndas" ADD CONSTRAINT "stakeholder_ndas_documentId_stakeholderId_fkey"
  FOREIGN KEY ("documentId", "stakeholderId") REFERENCES "document_stakeholders"("documentId", "stakeholderId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
