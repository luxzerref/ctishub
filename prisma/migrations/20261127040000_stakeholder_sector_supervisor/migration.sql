-- Additive internal CTIS Pembina Sektor field. Existing stakeholders remain NULL.
-- Independent of sector_id / Perpres sector taxonomy. No data is reassigned.
ALTER TABLE "stakeholders"
  ADD COLUMN "sector_supervisor_code" TEXT;

ALTER TABLE "stakeholders"
  ADD CONSTRAINT "stakeholders_sector_supervisor_code_check"
  CHECK ("sector_supervisor_code" IS NULL OR
         "sector_supervisor_code" IN ('D34','D41','D42','D43','D44'));

CREATE INDEX "stakeholders_sector_supervisor_code_idx"
  ON "stakeholders"("sector_supervisor_code");
