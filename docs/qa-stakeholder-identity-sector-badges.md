# QA PR-C — Identitas Stakeholder, badge sektor, dan ringkasan

## Lingkup
- Tabel menampilkan monogram fallback, nama alias pada baris pertama dan nama resmi pada baris kedua, bukan dalam tanda kurung.
- Profil menampilkan avatar monogram lebih besar, alias, nama resmi, badge sektor, status, dan aksi ikon dengan tooltip/aria-label.
- Master Data Sektor, daftar, profil, dan Distribusi Sektor memakai warna badge yang konsisten.
- Tone sektor didasarkan pada kode SKT001–SKT009, fallback melalui nama, dan warna netral untuk sektor baru.
- Ringkasan status tetap berasal dari API; Distribusi Sektor dapat dibuka/ditutup tanpa mengubah hitungan.
- Upload logo resmi tidak termasuk PR-C karena field logo/storage belum tersedia: monogram adalah fallback sementara.
- Tidak ada perubahan API, Prisma schema, permission, atau data.

## Checklist QA port 3002
1. Setelah CI hijau dan review, merge dan perbarui QA sesuai workflow. Jangan sentuh port 3001.
2. Cek KEMENKEU di daftar dan profil: dua baris dengan nama resmi Kementerian Keuangan, tanpa tanda kurung.
3. Cek monogram fallback di tabel dan header; nama panjang tidak berbenturan dengan tombol.
4. Uji warna kesembilan sektor, label teks tetap terlihat pada light/dark dan sektor baru netral.
5. Cek Master Data Sektor: kode teknis dan deskripsi tidak berubah, badge berwarna muncul.
6. Cek ikon mata, Edit, Arsip, keyboard Tab/Enter, tooltip, dan konfirmasi soft archive.
7. Buka/tutup Distribusi Sektor; total dan agregasi tidak berubah.
8. Cek mobile 390 px, tablet 768 px, laptop 1024 px, desktop 1440 px tanpa overflow.
9. Uji filter, search, sort, pagination, kontrol Kolom, dan halaman detail.

## Batas
Gunakan data sintetis QA saja. Penyimpanan logo resmi memerlukan rancangan dan review keamanan pada PR-D.
