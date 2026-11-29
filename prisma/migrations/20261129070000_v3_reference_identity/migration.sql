-- V3 phase 2: additive, transactional identity relations.
-- Preserve original codes, IDs, timestamps and archived records.
BEGIN;
ALTER TABLE reference_options ADD COLUMN "supervisorOptionId" TEXT;
ALTER TABLE reference_options ADD CONSTRAINT "reference_options_supervisorOptionId_fkey"
  FOREIGN KEY ("supervisorOptionId") REFERENCES reference_options(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "reference_options_supervisorOptionId_idx" ON reference_options("supervisorOptionId");

INSERT INTO reference_options (id, category, code, label, "isActive", "updatedAt")
SELECT 'ref_' || md5('sector_supervisor:' || v.code), 'sector_supervisor', v.code, v.label, true, CURRENT_TIMESTAMP
FROM (VALUES
  ('D34', 'Direktorat Keamanan Informasi Vital dan Data Strategis'),
  ('D41', 'Direktorat Keamanan Siber dan Sandi Keuangan, Perdagangan, dan Pariwisata'),
  ('D42', 'Direktorat Keamanan Siber dan Sandi Energi dan Sumber Daya Alam'),
  ('D43', 'Direktorat Keamanan Siber dan Sandi Teknologi Informasi dan Komunikasi, Media, dan Transportasi'),
  ('D44', 'Direktorat Keamanan Siber dan Sandi Industri'),
  ('INT', 'Internal Uker BSSN')
) AS v(code,label)
ON CONFLICT (category,code) DO NOTHING;

INSERT INTO reference_options (id,category,code,label,"supervisorOptionId","isActive","updatedAt")
SELECT 'ref_' || md5('ctis_label:' || v.code),'ctis_label',v.code,v.label,s.id,true,CURRENT_TIMESTAMP
FROM (VALUES
  ('KL_PUSAT', 'K/L Pusat', 'D34'),
  ('PEMDA', 'Pemerintah Daerah', 'D34'),
  ('KESEHATAN', 'Kesehatan', 'D34'),
  ('PENDIDIKAN', 'Pendidikan', 'D34'),
  ('PERTAHANAN', 'Pertahanan', 'D34'),
  ('KEUANGAN', 'Keuangan', 'D41'),
  ('ESDM', 'ESDM', 'D42'),
  ('TRANSPORTASI', 'Transportasi', 'D43'),
  ('TIK', 'TIK', 'D43'),
  ('INDUSTRI', 'Industri', 'D44'),
  ('UKER_BSSN', 'Internal Uker BSSN', 'INT'),
  ('INTERNASIONAL', 'Internasional', NULL),
  ('LAINNYA', 'Lainnya', NULL)
) AS v(code,label,supervisor)
LEFT JOIN reference_options s ON s.category='sector_supervisor' AND s.code=v.supervisor
ON CONFLICT (category,code) DO NOTHING;

-- Preserve unmatched historical classifications as retired options.
INSERT INTO reference_options (id,category,code,label,"isActive","updatedAt")
SELECT 'ref_' || md5('organization_type:' || v.code),'organization_type',v.code,v.code,false,CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "stakeholderType" AS code FROM "stakeholders" WHERE "stakeholderType" IS NOT NULL) v
ON CONFLICT (category,code) DO NOTHING;
ALTER TABLE "stakeholders" ADD COLUMN "organizationOptionId" TEXT;
UPDATE "stakeholders" t SET "organizationOptionId"=r.id FROM reference_options r
WHERE r.category='organization_type' AND r.code=t."stakeholderType";
ALTER TABLE "stakeholders" ADD CONSTRAINT "stakeholders_organizationOptionId_fkey"
  FOREIGN KEY ("organizationOptionId") REFERENCES reference_options(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stakeholders_organizationOptionId_idx" ON "stakeholders"("organizationOptionId");

INSERT INTO reference_options (id,category,code,label,"isActive","updatedAt")
SELECT 'ref_' || md5('sector_supervisor:' || v.code),'sector_supervisor',v.code,v.code,false,CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "sector_supervisor_code" AS code FROM "stakeholders" WHERE "sector_supervisor_code" IS NOT NULL) v
ON CONFLICT (category,code) DO NOTHING;
ALTER TABLE "stakeholders" ADD COLUMN "sectorSupervisorOptionId" TEXT;
UPDATE "stakeholders" t SET "sectorSupervisorOptionId"=r.id FROM reference_options r
WHERE r.category='sector_supervisor' AND r.code=t."sector_supervisor_code";
ALTER TABLE "stakeholders" ADD CONSTRAINT "stakeholders_sectorSupervisorOptionId_fkey"
  FOREIGN KEY ("sectorSupervisorOptionId") REFERENCES reference_options(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stakeholders_sectorSupervisorOptionId_idx" ON "stakeholders"("sectorSupervisorOptionId");

INSERT INTO reference_options (id,category,code,label,"isActive","updatedAt")
SELECT 'ref_' || md5('ctis_label:' || v.code),'ctis_label',v.code,v.code,false,CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "ctis_label_code" AS code FROM "stakeholders" WHERE "ctis_label_code" IS NOT NULL) v
ON CONFLICT (category,code) DO NOTHING;
ALTER TABLE "stakeholders" ADD COLUMN "ctisLabelOptionId" TEXT;
UPDATE "stakeholders" t SET "ctisLabelOptionId"=r.id FROM reference_options r
WHERE r.category='ctis_label' AND r.code=t."ctis_label_code";
ALTER TABLE "stakeholders" ADD CONSTRAINT "stakeholders_ctisLabelOptionId_fkey"
  FOREIGN KEY ("ctisLabelOptionId") REFERENCES reference_options(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stakeholders_ctisLabelOptionId_idx" ON "stakeholders"("ctisLabelOptionId");

INSERT INTO reference_options (id,category,code,label,"isActive","updatedAt")
SELECT 'ref_' || md5('activity_type:' || v.code),'activity_type',v.code,v.code,false,CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "activityType" AS code FROM "ctis_activities" WHERE "activityType" IS NOT NULL) v
ON CONFLICT (category,code) DO NOTHING;
ALTER TABLE "ctis_activities" ADD COLUMN "activityTypeOptionId" TEXT;
UPDATE "ctis_activities" t SET "activityTypeOptionId"=r.id FROM reference_options r
WHERE r.category='activity_type' AND r.code=t."activityType";
ALTER TABLE "ctis_activities" ADD CONSTRAINT "ctis_activities_activityTypeOptionId_fkey"
  FOREIGN KEY ("activityTypeOptionId") REFERENCES reference_options(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "ctis_activities_activityTypeOptionId_idx" ON "ctis_activities"("activityTypeOptionId");

INSERT INTO reference_options (id,category,code,label,"isActive","updatedAt")
SELECT 'ref_' || md5('vm_environment:' || v.code),'vm_environment',v.code,v.code,false,CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "environment" AS code FROM "vm_assets" WHERE "environment" IS NOT NULL) v
ON CONFLICT (category,code) DO NOTHING;
ALTER TABLE "vm_assets" ADD COLUMN "environmentOptionId" TEXT;
UPDATE "vm_assets" t SET "environmentOptionId"=r.id FROM reference_options r
WHERE r.category='vm_environment' AND r.code=t."environment";
ALTER TABLE "vm_assets" ADD CONSTRAINT "vm_assets_environmentOptionId_fkey"
  FOREIGN KEY ("environmentOptionId") REFERENCES reference_options(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "vm_assets_environmentOptionId_idx" ON "vm_assets"("environmentOptionId");

INSERT INTO reference_options (id,category,code,label,"isActive","updatedAt")
SELECT 'ref_' || md5('vm_operating_system:' || v.code),'vm_operating_system',v.code,v.code,false,CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "operatingSystem" AS code FROM "vm_assets" WHERE "operatingSystem" IS NOT NULL) v
ON CONFLICT (category,code) DO NOTHING;
ALTER TABLE "vm_assets" ADD COLUMN "operatingSystemOptionId" TEXT;
UPDATE "vm_assets" t SET "operatingSystemOptionId"=r.id FROM reference_options r
WHERE r.category='vm_operating_system' AND r.code=t."operatingSystem";
ALTER TABLE "vm_assets" ADD CONSTRAINT "vm_assets_operatingSystemOptionId_fkey"
  FOREIGN KEY ("operatingSystemOptionId") REFERENCES reference_options(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "vm_assets_operatingSystemOptionId_idx" ON "vm_assets"("operatingSystemOptionId");

INSERT INTO reference_options (id,category,code,label,"isActive","updatedAt")
SELECT 'ref_' || md5('vm_hypervisor:' || v.code),'vm_hypervisor',v.code,v.code,false,CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "hypervisor" AS code FROM "vm_assets" WHERE "hypervisor" IS NOT NULL) v
ON CONFLICT (category,code) DO NOTHING;
ALTER TABLE "vm_assets" ADD COLUMN "hypervisorOptionId" TEXT;
UPDATE "vm_assets" t SET "hypervisorOptionId"=r.id FROM reference_options r
WHERE r.category='vm_hypervisor' AND r.code=t."hypervisor";
ALTER TABLE "vm_assets" ADD CONSTRAINT "vm_assets_hypervisorOptionId_fkey"
  FOREIGN KEY ("hypervisorOptionId") REFERENCES reference_options(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "vm_assets_hypervisorOptionId_idx" ON "vm_assets"("hypervisorOptionId");

ALTER TABLE stakeholders DROP CONSTRAINT "stakeholders_sector_supervisor_code_check";
ALTER TABLE stakeholders DROP CONSTRAINT "stakeholders_ctis_label_supervisor_check";

CREATE FUNCTION ctis_v3_reference_id(category_value TEXT, code_value TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE matched TEXT;
BEGIN
  IF code_value IS NULL THEN RETURN NULL; END IF;
  SELECT id INTO matched FROM reference_options
    WHERE category=category_value AND code=code_value FOR SHARE;
  IF matched IS NULL THEN
    RAISE EXCEPTION 'Unknown reference in category %',category_value USING ERRCODE='23514';
  END IF;
  RETURN matched;
END; $$;
CREATE FUNCTION ctis_v3_sync_stakeholders() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_id TEXT;
BEGIN
  NEW."organizationOptionId" := ctis_v3_reference_id('organization_type', NEW."stakeholderType");
  NEW."sectorSupervisorOptionId" := ctis_v3_reference_id('sector_supervisor', NEW."sector_supervisor_code");
  NEW."ctisLabelOptionId" := ctis_v3_reference_id('ctis_label', NEW."ctis_label_code");
  IF NEW."ctisLabelOptionId" IS NOT NULL AND NEW."sectorSupervisorOptionId" IS NOT NULL THEN
    SELECT "supervisorOptionId" INTO parent_id FROM reference_options
      WHERE id=NEW."ctisLabelOptionId" FOR SHARE;
    IF parent_id IS DISTINCT FROM NEW."sectorSupervisorOptionId" THEN
      RAISE EXCEPTION 'Labeling CTIS does not belong to selected Pembina Sektor' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER ctis_v3_sync_stakeholders BEFORE INSERT OR UPDATE ON "stakeholders"
FOR EACH ROW EXECUTE FUNCTION ctis_v3_sync_stakeholders();

CREATE FUNCTION ctis_v3_sync_ctis_activities() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_id TEXT;
BEGIN
  NEW."activityTypeOptionId" := ctis_v3_reference_id('activity_type', NEW."activityType");

  RETURN NEW;
END; $$;
CREATE TRIGGER ctis_v3_sync_ctis_activities BEFORE INSERT OR UPDATE ON "ctis_activities"
FOR EACH ROW EXECUTE FUNCTION ctis_v3_sync_ctis_activities();

CREATE FUNCTION ctis_v3_sync_vm_assets() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_id TEXT;
BEGIN
  NEW."environmentOptionId" := ctis_v3_reference_id('vm_environment', NEW."environment");
  NEW."operatingSystemOptionId" := ctis_v3_reference_id('vm_operating_system', NEW."operatingSystem");
  NEW."hypervisorOptionId" := ctis_v3_reference_id('vm_hypervisor', NEW."hypervisor");

  RETURN NEW;
END; $$;
CREATE TRIGGER ctis_v3_sync_vm_assets BEFORE INSERT OR UPDATE ON "vm_assets"
FOR EACH ROW EXECUTE FUNCTION ctis_v3_sync_vm_assets();

CREATE FUNCTION ctis_v3_guard_reference_parent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."supervisorOptionId" IS NOT NULL AND (
    NEW.category <> 'ctis_label' OR NOT EXISTS (
      SELECT 1 FROM reference_options p WHERE p.id=NEW."supervisorOptionId" AND p.category='sector_supervisor'
    )
  ) THEN
    RAISE EXCEPTION 'Invalid Pembina reference' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.category IS DISTINCT FROM NEW.category THEN
      RAISE EXCEPTION 'Reference category is immutable' USING ERRCODE='23514';
    END IF;
    IF NEW."supervisorOptionId" IS DISTINCT FROM OLD."supervisorOptionId" AND EXISTS (
      SELECT 1 FROM stakeholders s WHERE s."ctisLabelOptionId"=OLD.id
        AND s."sectorSupervisorOptionId" IS NOT NULL
        AND s."sectorSupervisorOptionId" IS DISTINCT FROM NEW."supervisorOptionId"
    ) THEN
      RAISE EXCEPTION 'Existing stakeholder assignments prevent remapping' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER ctis_v3_guard_reference_parent BEFORE INSERT OR UPDATE ON reference_options
FOR EACH ROW EXECUTE FUNCTION ctis_v3_guard_reference_parent();

-- A legacy alias rename must be synchronized by the end of its transaction.
CREATE FUNCTION ctis_v3_check_reference_aliases() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.category='organization_type' AND EXISTS (
    SELECT 1 FROM "stakeholders" t WHERE t."organizationOptionId"=NEW.id AND t."stakeholderType" IS DISTINCT FROM NEW.code
  ) THEN RAISE EXCEPTION 'Reference alias update incomplete' USING ERRCODE='23514'; END IF;
  IF NEW.category='sector_supervisor' AND EXISTS (
    SELECT 1 FROM "stakeholders" t WHERE t."sectorSupervisorOptionId"=NEW.id AND t."sector_supervisor_code" IS DISTINCT FROM NEW.code
  ) THEN RAISE EXCEPTION 'Reference alias update incomplete' USING ERRCODE='23514'; END IF;
  IF NEW.category='ctis_label' AND EXISTS (
    SELECT 1 FROM "stakeholders" t WHERE t."ctisLabelOptionId"=NEW.id AND t."ctis_label_code" IS DISTINCT FROM NEW.code
  ) THEN RAISE EXCEPTION 'Reference alias update incomplete' USING ERRCODE='23514'; END IF;
  IF NEW.category='activity_type' AND EXISTS (
    SELECT 1 FROM "ctis_activities" t WHERE t."activityTypeOptionId"=NEW.id AND t."activityType" IS DISTINCT FROM NEW.code
  ) THEN RAISE EXCEPTION 'Reference alias update incomplete' USING ERRCODE='23514'; END IF;
  IF NEW.category='vm_environment' AND EXISTS (
    SELECT 1 FROM "vm_assets" t WHERE t."environmentOptionId"=NEW.id AND t."environment" IS DISTINCT FROM NEW.code
  ) THEN RAISE EXCEPTION 'Reference alias update incomplete' USING ERRCODE='23514'; END IF;
  IF NEW.category='vm_operating_system' AND EXISTS (
    SELECT 1 FROM "vm_assets" t WHERE t."operatingSystemOptionId"=NEW.id AND t."operatingSystem" IS DISTINCT FROM NEW.code
  ) THEN RAISE EXCEPTION 'Reference alias update incomplete' USING ERRCODE='23514'; END IF;
  IF NEW.category='vm_hypervisor' AND EXISTS (
    SELECT 1 FROM "vm_assets" t WHERE t."hypervisorOptionId"=NEW.id AND t."hypervisor" IS DISTINCT FROM NEW.code
  ) THEN RAISE EXCEPTION 'Reference alias update incomplete' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER ctis_v3_check_reference_aliases
AFTER UPDATE ON reference_options DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (OLD.code IS DISTINCT FROM NEW.code)
EXECUTE FUNCTION ctis_v3_check_reference_aliases();

COMMIT;
