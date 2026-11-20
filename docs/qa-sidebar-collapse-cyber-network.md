# QA PR-B — Sidebar icon-only dan cyber SVG

## Perubahan
- Tombol chevron baru di navigasi sidebar pada desktop:
  mode expanded menampilkan logo, nama menu, dan status; collapsed menampilkan ikon/menu tooltip.
- Preferensi disimpan lokal pada key `justctis.sidebar.collapsed`.
  Tanpa localStorage, toggle tetap bekerja pada sesi saat ini.
- Pada mobile (≤840 px), drawer tetap tampil expanded dan tombol desktop disembunyikan.
  Pembukaan, penutupan, fokus keyboard dan Escape tetap memakai mekanisme sebelumnya.
- Ilustrasi gedung footer sidebar diganti komponen SVG statis bertema topologi node
  yang mengikuti token light/dark. Halaman login tetap menggunakan artwork lama.
- Tidak ada endpoint, schema, permission, login policy atau database yang diubah.

## Checklist QA port 3002
1. Perbarui QA sesudah CI hijau dan merge main; jangan sentuh release port 3001.
2. Desktop 1440/1024 px: klik tombol collapse, pastikan sidebar menyusut ke ~76 px dan konten utama melebar.
3. Dalam collapsed mode, cek semua ikon menu, active state, tooltip hover, Tab/Enter,
   navigasi, dan breadcrumb. Klik expand dan pastikan teks menu kembali.
4. Refresh halaman; status collapsed tersimpan. Coba nonaktifkan storage; toggle tetap responsif.
5. Mobile 390/768 px: hamburger membuka drawer lebar penuh seperti sebelumnya,
   teks menu dan tombol Tutup tampil; Escape dan navigasi menutup drawer dan memulihkan fokus.
6. Sidebar expanded: SVG jaringan node tampil proporsional di footer tanpa gambar kota;
   logo JUSTCTIS pada header tetap ada.
7. Periksa light/dark, semua pilihan accent, keyboard focus dan reduced motion.
8. Pastikan halaman login tetap menampilkan ilustrasi sebelumnya dan autentikasi tidak berubah.

## Batas
Tugas profil logo resmi, badge sektor, statistik, dan Migrasi Excel
ditangani pada PR berikutnya. Gunakan data sintetis QA.
