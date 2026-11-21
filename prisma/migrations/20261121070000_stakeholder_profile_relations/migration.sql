-- CTIS Stakeholder Profile V2: additive nullable references; no existing row is deleted.
-- The same fields are added to prisma/schema.prisma by tools/patch_schema.py.
ALTER TABLE reference_options ADD COLUMN IF NOT EXISTS "sectorId" TEXT;
ALTER TABLE stakeholders ADD COLUMN IF NOT EXISTS "ownershipOptionId" TEXT;
ALTER TABLE stakeholders ADD COLUMN IF NOT EXISTS "subsectorOptionId" TEXT;
ALTER TABLE stakeholders ADD COLUMN IF NOT EXISTS "parentStakeholderId" TEXT;

-- A missing organization type must remain NULL, never default to 'organization'.
ALTER TABLE stakeholders ALTER COLUMN "stakeholderType" DROP DEFAULT;

ALTER TABLE reference_options
  ADD CONSTRAINT reference_options_sectorId_fkey
  FOREIGN KEY ("sectorId") REFERENCES sectors(id)
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE stakeholders
  ADD CONSTRAINT stakeholders_ownershipOptionId_fkey
  FOREIGN KEY ("ownershipOptionId") REFERENCES reference_options(id)
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE stakeholders
  ADD CONSTRAINT stakeholders_subsectorOptionId_fkey
  FOREIGN KEY ("subsectorOptionId") REFERENCES reference_options(id)
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE stakeholders
  ADD CONSTRAINT stakeholders_parentStakeholderId_fkey
  FOREIGN KEY ("parentStakeholderId") REFERENCES stakeholders(id)
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS reference_options_category_sectorId_isActive_label_idx
  ON reference_options(category, "sectorId", "isActive", label);
CREATE INDEX IF NOT EXISTS stakeholders_ownershipOptionId_idx
  ON stakeholders("ownershipOptionId");
CREATE INDEX IF NOT EXISTS stakeholders_subsectorOptionId_idx
  ON stakeholders("subsectorOptionId");
CREATE INDEX IF NOT EXISTS stakeholders_parentStakeholderId_idx
  ON stakeholders("parentStakeholderId");

-- Enforce category and sector consistency even for integrations and direct SQL.
CREATE FUNCTION ctis_validate_stakeholder_profile_v2()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  selected_category TEXT;
  selected_sector TEXT;
BEGIN
  IF NEW."ownershipOptionId" IS NOT NULL THEN
    SELECT category INTO selected_category
    FROM reference_options WHERE id = NEW."ownershipOptionId";
    IF selected_category IS DISTINCT FROM 'ownership_type' THEN
      RAISE EXCEPTION 'Invalid ownership reference category'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW."subsectorOptionId" IS NOT NULL THEN
    SELECT category, "sectorId" INTO selected_category, selected_sector
    FROM reference_options WHERE id = NEW."subsectorOptionId";
    IF selected_category IS DISTINCT FROM 'industry_subsector'
       OR selected_sector IS NULL
       OR NEW."sectorId" IS DISTINCT FROM selected_sector THEN
      RAISE EXCEPTION 'Invalid industry subsector for stakeholder sector'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW."parentStakeholderId" IS NOT NULL THEN
    -- Serialize hierarchy writes so two concurrent updates cannot make A <-> B.
    PERFORM pg_advisory_xact_lock(17321, 2);
    IF NEW."parentStakeholderId" = NEW.id THEN
      RAISE EXCEPTION 'Stakeholder cannot be its own parent'
        USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
      WITH RECURSIVE ancestors(id, parent_id) AS (
        SELECT id, "parentStakeholderId"
        FROM stakeholders
        WHERE id = NEW."parentStakeholderId"
        UNION
        SELECT s.id, s."parentStakeholderId"
        FROM stakeholders s
        INNER JOIN ancestors a ON s.id = a.parent_id
      )
      SELECT 1 FROM ancestors WHERE id = NEW.id
    ) THEN
      RAISE EXCEPTION 'Circular stakeholder parent relationship'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER ctis_stakeholder_profile_v2_guard
BEFORE INSERT OR UPDATE OF "ownershipOptionId", "subsectorOptionId", "sectorId", "parentStakeholderId"
ON stakeholders
FOR EACH ROW EXECUTE FUNCTION ctis_validate_stakeholder_profile_v2();

-- Prevent retagging a referenced master into a different category/sector.
CREATE FUNCTION ctis_validate_reference_option_v2()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.category IS DISTINCT FROM NEW.category
     OR OLD."sectorId" IS DISTINCT FROM NEW."sectorId" THEN
    IF EXISTS (
      SELECT 1 FROM stakeholders WHERE "ownershipOptionId" = OLD.id
    ) AND NEW.category <> 'ownership_type' THEN
      RAISE EXCEPTION 'Referenced ownership option category cannot change'
        USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
      SELECT 1 FROM stakeholders s
      WHERE s."subsectorOptionId" = OLD.id
        AND (NEW.category <> 'industry_subsector'
             OR s."sectorId" IS DISTINCT FROM NEW."sectorId")
    ) THEN
      RAISE EXCEPTION 'Referenced subsector category or sector cannot change'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ctis_reference_option_v2_guard
BEFORE UPDATE OF category, "sectorId"
ON reference_options
FOR EACH ROW EXECUTE FUNCTION ctis_validate_reference_option_v2();
