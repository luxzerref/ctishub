-- Subsector reference seeds tied to existing sectors (SKT001-SKT009).
-- These are CTIS internal taxonomy entries, not additional legally designated IIV sectors.
DO $$
BEGIN
  IF (SELECT COUNT(*) FROM sectors WHERE code BETWEEN 'SKT001' AND 'SKT009') <> 9 THEN
    RAISE EXCEPTION 'SKT001-SKT009 must exist before subsector seed';
  END IF;
END $$;

INSERT INTO reference_options (
  id, category, code, label, "sectorId", "sortOrder", "isActive"
)
SELECT
  'ref_' || md5('industry_subsector:' || v.code),
  'industry_subsector', v.code, v.label, s.id, 0, true
FROM (VALUES
  ('SKT001','SUB001001','Pemerintahan'),
  ('SKT002','SUB002001','Migas'),
  ('SKT002','SUB002002','Ketenagalistrikan'),
  ('SKT002','SUB002003','Pertambangan'),
  ('SKT003','SUB003001','Transportasi Darat'),
  ('SKT003','SUB003002','Transportasi Laut'),
  ('SKT003','SUB003003','Transportasi Udara'),
  ('SKT003','SUB003004','Perkeretaapian'),
  ('SKT004','SUB004001','Perbankan'),
  ('SKT004','SUB004002','Asuransi'),
  ('SKT004','SUB004003','Pasar Modal'),
  ('SKT004','SUB004004','Pembayaran/Fintech'),
  ('SKT005','SUB005001','Pelayanan Kesehatan'),
  ('SKT005','SUB005002','Farmasi'),
  ('SKT006','SUB006001','Telekomunikasi'),
  ('SKT006','SUB006002','Pusat Data'),
  ('SKT006','SUB006003','Layanan Digital'),
  ('SKT007','SUB007001','Pertanian'),
  ('SKT007','SUB007002','Peternakan'),
  ('SKT007','SUB007003','Perikanan'),
  ('SKT007','SUB007004','Distribusi Pangan'),
  ('SKT008','SUB008001','Industri Pertahanan'),
  ('SKT008','SUB008002','Sistem Pertahanan'),
  ('SKT009','SUB009001','National CERT/CSIRT'),
  ('SKT009','SUB009002','Keamanan Siber'),
  ('SKT009','SUB009003','Koordinasi CERT/CSIRT'),
  ('SKT009','SUB009004','Lainnya')
) AS v(sector_code, code, label)
JOIN sectors s ON s.code = v.sector_code
ON CONFLICT (category, code) DO NOTHING;
