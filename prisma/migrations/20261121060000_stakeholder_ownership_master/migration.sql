-- CTIS Stakeholder Ownership Master (additive)
-- Codes are stable, labels may be edited later by a permitted administrator.
INSERT INTO reference_options (
  id, category, code, label, "sortOrder", "isActive"
)
SELECT
  'ref_' || md5('ownership_type:' || v.code),
  'ownership_type', v.code, v.label, 0, true
FROM (VALUES
  ('OWN001', 'Pemerintah Pusat'),
  ('OWN002', 'Pemerintah Daerah'),
  ('OWN003', 'BUMN'),
  ('OWN004', 'BUMD'),
  ('OWN005', 'Swasta'),
  ('OWN006', 'Pemerintah Asing'),
  ('OWN007', 'Organisasi Internasional / Antarpemerintah'),
  ('OWN008', 'Yayasan / Asosiasi / Nirlaba'),
  ('OWN009', 'Lainnya')
) AS v(code, label)
ON CONFLICT (category, code) DO NOTHING;
