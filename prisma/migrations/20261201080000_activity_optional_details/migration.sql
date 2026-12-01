-- Incomplete planning information is unknown, not a fabricated end time/PIC/method.
BEGIN;
ALTER TABLE "ctis_activities"
  ALTER COLUMN "endsAt" DROP NOT NULL,
  ALTER COLUMN "picName" DROP NOT NULL,
  ALTER COLUMN "method" DROP NOT NULL;
COMMIT;
