-- Forward-only, non-destructive change to permitted Pembina Sektor codes.
-- Existing rows, sector classification and NULL values are preserved.
-- The earlier migration is immutable because it may already be applied on QA.
ALTER TABLE "stakeholders"
  DROP CONSTRAINT "stakeholders_sector_supervisor_code_check",
  ADD CONSTRAINT "stakeholders_sector_supervisor_code_check"
    CHECK ("sector_supervisor_code" IS NULL OR
      "sector_supervisor_code" IN ('D34','D41','D42','D43','D44','INT'));
