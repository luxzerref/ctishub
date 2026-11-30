-- Editable import aliases are metadata, not operational identities.
-- Reserve original code and ID, then retain previous aliases until the owner is deleted.
BEGIN;
ALTER TABLE sectors ADD COLUMN "importAlias" TEXT, ADD COLUMN "badgeTone" TEXT;
ALTER TABLE reference_options ADD COLUMN "importAlias" TEXT, ADD COLUMN "badgeTone" TEXT;
ALTER TABLE sectors ADD CONSTRAINT sectors_badge_tone_check CHECK ("badgeTone" IS NULL OR "badgeTone" IN ('government','energy','transport','finance','health','ict','food','defense','neutral'));
ALTER TABLE reference_options ADD CONSTRAINT reference_options_badge_tone_check CHECK ("badgeTone" IS NULL OR "badgeTone" IN ('government','energy','transport','finance','health','ict','food','defense','neutral'));
ALTER TABLE sectors ADD CONSTRAINT sectors_import_alias_check CHECK ("importAlias" IS NULL OR "importAlias" ~ '^[A-Z][A-Z0-9_]{1,63}$');
ALTER TABLE reference_options ADD CONSTRAINT reference_options_import_alias_check CHECK ("importAlias" IS NULL OR "importAlias" ~ '^[A-Z][A-Z0-9_]{1,63}$');

CREATE TABLE master_import_aliases (
  scope TEXT NOT NULL,
  alias TEXT NOT NULL,
  "sectorId" TEXT,
  "referenceOptionId" TEXT,
  CONSTRAINT master_import_aliases_pkey PRIMARY KEY (scope, alias),
  CONSTRAINT master_import_aliases_owner_check CHECK (
    (scope = 'sector' AND "sectorId" IS NOT NULL AND "referenceOptionId" IS NULL) OR
    (scope <> 'sector' AND "sectorId" IS NULL AND "referenceOptionId" IS NOT NULL)
  ),
  CONSTRAINT "master_import_aliases_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES sectors(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "master_import_aliases_referenceOptionId_fkey" FOREIGN KEY ("referenceOptionId") REFERENCES reference_options(id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "master_import_aliases_sectorId_idx" ON master_import_aliases("sectorId");
CREATE INDEX "master_import_aliases_referenceOptionId_idx" ON master_import_aliases("referenceOptionId");

-- The primary key serializes concurrent claims; no unrelated record may take a retained alias.
CREATE FUNCTION ctis_claim_master_alias(scope_value TEXT, value TEXT, sector_value TEXT, option_value TEXT)
RETURNS VOID LANGUAGE plpgsql AS $claim$
DECLARE claimed TEXT;
BEGIN
  IF value IS NULL OR btrim(value) = '' THEN RETURN; END IF;
  INSERT INTO master_import_aliases(scope, alias, "sectorId", "referenceOptionId")
  VALUES(scope_value, upper(btrim(value)), sector_value, option_value)
  ON CONFLICT (scope, alias) DO UPDATE SET alias = EXCLUDED.alias
  WHERE master_import_aliases."sectorId" IS NOT DISTINCT FROM EXCLUDED."sectorId"
    AND master_import_aliases."referenceOptionId" IS NOT DISTINCT FROM EXCLUDED."referenceOptionId"
  RETURNING alias INTO claimed;
  IF claimed IS NULL THEN
    RAISE EXCEPTION 'Import alias is already reserved' USING ERRCODE='23505';
  END IF;
END; $claim$;

CREATE FUNCTION ctis_sync_master_alias() RETURNS TRIGGER LANGUAGE plpgsql AS $sync$
BEGIN
  IF TG_TABLE_NAME = 'sectors' THEN
    PERFORM ctis_claim_master_alias('sector', NEW.id, NEW.id, NULL);
    PERFORM ctis_claim_master_alias('sector', NEW.code, NEW.id, NULL);
    PERFORM ctis_claim_master_alias('sector', NEW."importAlias", NEW.id, NULL);
  ELSE
    PERFORM ctis_claim_master_alias(NEW.category, NEW.id, NULL, NEW.id);
    PERFORM ctis_claim_master_alias(NEW.category, NEW.code, NULL, NEW.id);
    PERFORM ctis_claim_master_alias(NEW.category, NEW."importAlias", NULL, NEW.id);
  END IF;
  RETURN NEW;
END; $sync$;
CREATE TRIGGER ctis_sync_sector_alias AFTER INSERT OR UPDATE OF code, "importAlias" ON sectors
FOR EACH ROW EXECUTE FUNCTION ctis_sync_master_alias();
CREATE TRIGGER ctis_sync_reference_alias AFTER INSERT OR UPDATE OF code, "importAlias" ON reference_options
FOR EACH ROW EXECUTE FUNCTION ctis_sync_master_alias();

-- Union removes identical code/ID entries for V3-generated identities.
-- A cross-owner collision aborts the migration rather than reassigning imports.
INSERT INTO master_import_aliases(scope, alias, "sectorId")
SELECT DISTINCT 'sector', upper(btrim(v.value)), s.id
FROM sectors s CROSS JOIN LATERAL (VALUES(s.id),(s.code)) v(value)
WHERE btrim(v.value) <> '';
INSERT INTO master_import_aliases(scope, alias, "referenceOptionId")
SELECT DISTINCT r.category, upper(btrim(v.value)), r.id
FROM reference_options r CROSS JOIN LATERAL (VALUES(r.id),(r.code)) v(value)
WHERE btrim(v.value) <> '';
COMMIT;
