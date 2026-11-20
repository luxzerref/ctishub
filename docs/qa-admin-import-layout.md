# QA PR-E — Administrasi dan Migrasi Spreadsheet

## Scope
- Menu Administrasi memakai ikon dan grid yang mengisi lebar secara seimbang; daftar tab tetap disaring berdasarkan izin server.
- Navigasi pilihan impor Stakeholder/Kegiatan/VM menjadi horizontal pada desktop dan satu kolom pada mobile.
- Panduan panjang dipindahkan ke disclosure Petunjuk/Keamanan; alur Template → File → Preview → Impor terlihat di atas form.
- Hasil preview Kegiatan/VM menunjukkan badge jumlah valid dan tidak valid tanpa mengubah payload atau endpoint.
- Semua batas: 2 MB, 500 baris, izin impor, dry-run, preview token, konfirmasi, audit dan server lock tetap berlaku.

## QA port 3002
1. Perbarui QA hanya setelah CI hijau, review dan merge; port release 3001 tidak berubah.
2. Login administrator QA, buka enam tab Admin; ikon teratur dan semua tab berizin bisa dipilih di desktop/mobile.
3. Buka Migrasi Excel dan pilih Stakeholder/Kegiatan/Inventaris VM; perpindahan kategori mengubah panel yang sesuai.
4. Cek tombol template CSV/XLSX, file input, preview dan impor disabled sebelum syarat tercapai.
5. Dengan CSV/XLSX sintetis, uji preview valid dan invalid, status badge benar, detail error terbaca.
6. Untuk Kegiatan/VM, import tetap terkunci oleh konfigurasi operator bila belum diaktifkan; jangan bypass.
7. Uji tombol expand/collapse Panduan Keamanan, dark/light, 390/768/1024/1440 px.
8. Jangan gunakan file riil, kredensial, akses produksi, atau mengubah permission.

## Batas
Perubahan murni UI/CSS/test tanpa migrasi maupun perubahan API. Data import tidak dijalankan selama pembuatan PR.
