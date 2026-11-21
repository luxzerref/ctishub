-- CTIS Stakeholder Taxonomy V2
-- Non-destructive master data migration.
-- Preserve stakeholder records and existing master IDs.

-- Safety check: ORG003 and ORG007 change meaning.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM stakeholders
    WHERE "stakeholderType" IN ('ORG003', 'ORG007')
  ) THEN
    RAISE EXCEPTION
      'Migration blocked: review stakeholders using ORG003 or ORG007';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM sectors
    WHERE code IN (
      'SKT001','SKT002','SKT003',
      'SKT004','SKT005','SKT006',
      'SKT007','SKT008','SKT009'
    )
  ) <> 9 THEN
    RAISE EXCEPTION
      'Migration blocked: sector master is incomplete';
  END IF;
END $$;

-- Update sector labels without changing IDs or codes.
UPDATE sectors AS s
SET
  name = v.name,
  "updatedAt" = CURRENT_TIMESTAMP
FROM (VALUES
  ('SKT001', 'Administrasi Pemerintahan'),
  ('SKT002', 'Energi dan Sumber Daya Mineral'),
  ('SKT003', 'Transportasi'),
  ('SKT004', 'Keuangan'),
  ('SKT005', 'Kesehatan'),
  ('SKT006', 'Teknologi Informasi dan Komunikasi'),
  ('SKT007', 'Pangan'),
  ('SKT008', 'Pertahanan'),
  ('SKT009', 'Lainnya')
) AS v(code, name)
WHERE s.code = v.code
  AND s.name IS DISTINCT FROM v.name;

-- Update existing organization labels and add ORG009.
INSERT INTO reference_options (
  id, category, code, label,
  "sortOrder", "isActive",
  "createdAt", "updatedAt"
)
SELECT
  'ref_' || md5('organization_type:' || v.code),
  'organization_type',
  v.code,
  v.label,
  0,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (VALUES
  ('ORG001', 'K/L PUSAT & LEMBAGA NEGARA'),
  ('ORG002', 'PEMERINTAH DAERAH'),
  ('ORG003', 'LEMBAGA PUBLIK KHUSUS / BADAN HUKUM PUBLIK'),
  ('ORG004', 'BUMN / BUMD'),
  ('ORG005', 'SWASTA / KORPORASI'),
  ('ORG006', 'PENDIDIKAN / UNIVERSITAS'),
  ('ORG007', 'RUMAH SAKIT'),
  ('ORG008', 'LAINNYA'),
  ('ORG009', 'INSTANSI / ORGANISASI INTERNASIONAL')
) AS v(code, label)
ON CONFLICT (category, code)
DO UPDATE SET
  label = EXCLUDED.label,
  "updatedAt" = CURRENT_TIMESTAMP;

-- Legacy "organization" remains available temporarily.
-- Remove its default usage in application code first.
