# QA — Logo default, pilihan sektor saat edit, dan nomor Dashboard

## Perubahan
- 'KE' adalah monogram KEMENKEU; diganti dengan ikon instansi generik berbentuk gambar SVG statis, bukan logo resmi.
- Avatar menerima opsi logo URL untuk integrasi upload selanjutnya (Issue #30), dengan fallback aman bila gambar gagal tampil.
- Sektor Edit memakai nilai terkontrol dan memuat pilihan secara asinkron tanpa mereset FK stakeholder. Save disabled sampai pilihan lengkap.
- Sektor yang dinonaktifkan tetap ditampilkan sebagai pilihan lama (nonaktif), tanpa memaksa pemindahan data.
- Angka dekoratif '01' di Dashboard sidebar dihapus.

## QA server port 3002
1. Perbarui QA setelah CI hijau/merge. Jangan sentuh 3001.
2. Periksa KEMENKEU pada tabel dan profil: gambar generic, bukan 'KE'. Jangan menganggapnya logo asli Kemenkeu.
3. Profil Edit: Sektor yang terhubung ke ADM PEMERINTAH harus langsung terbaca; saat API lambat tidak berubah ke Belum ditetapkan.
4. Pada loading sektor / API gagal, tombol Simpan disabled sehingga tidak mengirim relasi null.
5. Coba mengganti sektor ke sektor lain dan kembali dengan data sintetis; pilihan tidak tertukar.
6. Di sidebar Dashboard tidak tampil angka '01', menu lain tetap normal. Periksa expanded/collapsed.
7. Penggantian logo melalui Edit belum termasuk dalam PR UI ini; pekerjaan backend tersendiri karena memerlukan storage dan audit keamanan.
