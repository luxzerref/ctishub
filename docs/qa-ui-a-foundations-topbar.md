# QA — PR-A / Fondasi UI dan Topbar

## Lingkup
- Primary/secondary/danger menggunakan warna aman untuk light dan dark mode.
- Tinggi tombol dan jarak ikon lebih konsisten (38–39 px desktop, 35–36 px mobile).
- Garis tabel stakeholder kini menyambung ke sisi dalam panel tanpa inset margin.
- Header/toolbar tetap menggunakan divider dan spacing yang konsisten.
- Urutan topbar ketika login: Notifikasi → Profil → Settings → Logout.
- Urutan ketika belum login: Notifikasi → Settings → Masuk.
- Tidak ada perubahan RBAC, API, schema, data, atau perilaku logout.

## QA manual port 3002 (setelah CI sukses, review, dan merge)
1. Login sebagai administrator QA, cek urutan ikon pada topbar. Pastikan Settings mendahului Logout.
2. Klik Settings; uji perubahan tema terang/gelap dan aksen, klik di luar dan tekan Escape.
3. Klik Logout dan login ulang, pastikan session management tetap bekerja.
4. Periksa tombol Tambah/Import di Stakeholder serta tombol Simpan/Batal/Arsipkan pada profil:
   warna primary, secondary, danger terbaca di kedua tema, termasuk disabled.
5. Periksa daftar Stakeholder: border header, baris tabel, dan pagination tersambung
   sampai batas konten panel, tidak ada garis menggantung atau dua garis tumpang tindih.
6. Periksa Admin > Master Data dan Migrasi Excel agar styling tombol tidak rusak.
7. Verifikasi desktop 1440/1024 px dan mobile 390 px, tidak ada horizontal overflow
   halaman, tombol fokus keyboard jelas; mengaktifkan reduced motion tidak memaksa transisi.

## Batas
- Tidak ada migrasi atau perubahan database.
- Jangan sentuh port release 3001.
- Sidebar collapse, cyber SVG, sektor berwarna, serta logo adalah PR lain.
