-- Preserve existing agreements; no inferred primary or final designation.
BEGIN;
ALTER TABLE "stakeholder_ndas"
  ADD COLUMN "agreementStage" TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN "selectionStatus" TEXT NOT NULL DEFAULT 'unselected';
ALTER TABLE "stakeholder_ndas"
  ADD CONSTRAINT "nda_agreement_stage_check" CHECK ("agreementStage" IN ('unknown','draft','final')),
  ADD CONSTRAINT "nda_selection_status_check" CHECK ("selectionStatus" IN ('unselected','primary','historical')),
  ADD CONSTRAINT "nda_primary_requires_final_document" CHECK ("selectionStatus" <> 'primary' OR ("agreementStage" = 'final' AND "documentId" IS NOT NULL));
CREATE UNIQUE INDEX "stakeholder_ndas_one_primary_per_stakeholder" ON "stakeholder_ndas" ("stakeholderId") WHERE "selectionStatus" = 'primary';
COMMIT;
