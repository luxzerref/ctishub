-- Forward-only policy change: CTIS Labeling can be populated even when
-- Pembina Sektor is NULL. If a Pembina is set, the label must still match.
-- Preserve every existing value; do not modify already-applied migrations.
ALTER TABLE "stakeholders"
  DROP CONSTRAINT "stakeholders_ctis_label_supervisor_check",
  ADD CONSTRAINT "stakeholders_ctis_label_supervisor_check"
  CHECK (
    "ctis_label_code" IS NULL
    OR (
      "ctis_label_code" IN (
        'KL_PUSAT','PEMDA','KESEHATAN','PENDIDIKAN','PERTAHANAN',
        'KEUANGAN','ESDM','TRANSPORTASI','TIK','INDUSTRI',
        'UKER_BSSN','INTERNASIONAL','LAINNYA'
      )
      AND (
        "sector_supervisor_code" IS NULL
        OR ((
          ("sector_supervisor_code" = 'D34' AND "ctis_label_code" IN
            ('KL_PUSAT','PEMDA','KESEHATAN','PENDIDIKAN','PERTAHANAN'))
          OR ("sector_supervisor_code" = 'D41' AND "ctis_label_code" = 'KEUANGAN')
          OR ("sector_supervisor_code" = 'D42' AND "ctis_label_code" = 'ESDM')
          OR ("sector_supervisor_code" = 'D43' AND "ctis_label_code" IN ('TRANSPORTASI','TIK'))
          OR ("sector_supervisor_code" = 'D44' AND "ctis_label_code" = 'INDUSTRI')
          OR ("sector_supervisor_code" = 'INT' AND "ctis_label_code" = 'UKER_BSSN')
        )) IS TRUE
      )
    )
  );
