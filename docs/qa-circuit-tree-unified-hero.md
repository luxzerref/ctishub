# QA PR-F — Sidebar Circuit Tree & Unified Section Hero

## Implementasi
- Footer sidebar menggunakan SVG **circuit tree** dekoratif dua warna (blue + slate), mengganti heksagon, tanpa aset jaringan asli, dan tanpa gambar eksternal.
- Menghilangkan panel status demo statis agar ruang ilustrasi di sidebar tidak terfragmentasi. Lingkungan QA/produksi tetap dibedakan dengan prosedur operasional, bukan dengan label statis tersebut.
- Membuat `SectionHero` reusable dengan eyebrow, judul, deskripsi dan tagline; dot-grid lembut di sisi kanan.
- Menyeragamkan heading Dashboard, Stakeholder (daftar/detail), Kegiatan (daftar/detail/baru), Kalender, Inventaris VM (daftar/detail/baru), Administrasi, Integrasi Hermes, dan halaman modul dalam pengembangan.
- Seluruh data KPI, permission, API, status, pencarian, maupun konten form tetap tidak berubah.
- Light/dark theme, mobile breakpoint, collapsed desktop sidebar tetap didukung.

## Checklist verifikasi QA port 3002
1. Perbarui worktree QA setelah CI dan merge; jangan sentuh production 3001.
2. Sidebar expanded: ilustrasi pohon jaringan tampil di bawah menu tanpa kotak tambahan, tidak menimpa navigasi; collapsed: ilustrasi tidak tampil dan tombol expand tetap berfungsi.
3. Dashboard dan semua menu utama menampilkan hero konsisten: eyebrow `// CTIS ...`, judul besar, keterangan singkat, dot-grid sisi kanan, tagline.
4. Menu belum tersedia (Dokumen, Keuangan, Pelaporan) tetap menampilkan status `Dalam pengembangan`; jangan terkesan sudah aktif.
5. Light/dark dan aksen warna: kontras teks, dot grid dan circuit-tree terbaca.
6. Viewport 1440, 1024, 840, 768, 390 px: tidak ada header terpotong / horizontal scroll halaman.
7. Uji keyboard Tab, navigasi sidebar, pembukaan drawer mobile, fokus dan urutan Settings/Logout.
8. Periksa Dashboard total/filter, Stakeholder aksi, Administrasi dan Integrasi tetap mengikuti permission.

## Batas
Tidak ada migrasi database, dummy KPI, data/logo instansi fiktif, perubahan API/permission ataupun deploy produksi.
