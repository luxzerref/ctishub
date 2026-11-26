-- Additive, non-destructive: preserve both original DATE columns and all rows.
-- Existing entries have unknown precision (NULL); do not reinterpret January 1
-- values as actual day-level dates without operator confirmation.
ALTER TABLE "stakeholders"
  ADD COLUMN "submitted_at_precision" TEXT,
  ADD COLUMN "implemented_at_precision" TEXT;

ALTER TABLE "stakeholders"
  ADD CONSTRAINT "stakeholders_submitted_at_precision_check"
    CHECK (
      "submitted_at_precision" IS NULL
      OR ("submitted_at_precision" = 'day' AND "submittedAt" IS NOT NULL)
      OR ("submitted_at_precision" = 'year' AND "submittedAt" IS NOT NULL
        AND EXTRACT(MONTH FROM "submittedAt") = 1
        AND EXTRACT(DAY FROM "submittedAt") = 1)
    ),
  ADD CONSTRAINT "stakeholders_implemented_at_precision_check"
    CHECK (
      "implemented_at_precision" IS NULL
      OR ("implemented_at_precision" = 'day' AND "implementedAt" IS NOT NULL)
      OR ("implemented_at_precision" = 'year' AND "implementedAt" IS NOT NULL
        AND EXTRACT(MONTH FROM "implementedAt") = 1
        AND EXTRACT(DAY FROM "implementedAt") = 1)
    );
