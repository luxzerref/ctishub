-- Additive CTIS labeling, separate from Sector/SKT and Industry Subsector.
-- All historical stakeholder rows retain NULL ctis_label_code.
-- Database protects the parent-child relationship, even for direct SQL writes.
ALTER TABLE "stakeholders" ADD COLUMN "ctis_label_code" TEXT;

ALTER TABLE "stakeholders"
  ADD CONSTRAINT "stakeholders_ctis_label_supervisor_check"
  CHECK (
    "ctis_label_code" IS NULL
    OR (("sector_supervisor_code" = 'D34' AND "ctis_label_code" IN
      ('KL_PUSAT','PEMDA','KESEHATAN','PENDIDIKAN','PERTAHANAN'))
    OR ("sector_supervisor_code" = 'D41' AND "ctis_label_code" = 'KEUANGAN')
    OR ("sector_supervisor_code" = 'D42' AND "ctis_label_code" = 'ESDM')
    OR ("sector_supervisor_code" = 'D43' AND "ctis_label_code" IN ('TRANSPORTASI','TIK'))
    OR ("sector_supervisor_code" = 'D44' AND "ctis_label_code" = 'INDUSTRI')
    OR ("sector_supervisor_code" = 'INT' AND "ctis_label_code" = 'UKER_BSSN')
    OR ("sector_supervisor_code" IS NULL AND "ctis_label_code" IN
      ('INTERNASIONAL','LAINNYA'))) IS TRUE
  );

CREATE INDEX "stakeholders_ctis_label_code_idx" ON "stakeholders"("ctis_label_code");
