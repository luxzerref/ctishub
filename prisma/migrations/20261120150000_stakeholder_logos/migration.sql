-- Additive and reversible storage for private stakeholder logo PNGs.
-- No existing stakeholder or role row is updated or deleted.
CREATE TABLE "stakeholder_logos" (
  "stakeholderId" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "bytes" BYTEA NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stakeholder_logos_pkey" PRIMARY KEY ("stakeholderId")
);

ALTER TABLE "stakeholder_logos"
  ADD CONSTRAINT "stakeholder_logos_stakeholderId_fkey"
  FOREIGN KEY ("stakeholderId") REFERENCES "stakeholders"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
