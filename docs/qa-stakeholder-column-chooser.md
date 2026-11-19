# QA — Stakeholder: pengaturan kolom tabel

## Lingkup
- Modul `/stakeholders` menyediakan kontrol **Kolom** setelah filter.
- Kolom opsional: Sektor, PIC, Aset Whitelist, Pengajuan, Mulai implementasi, dan Status.
- **Nomor, Stakeholder, dan Aksi** selalu terlihat, termasuk setelah semua kolom opsional disembunyikan.
- Kondisi awal menampilkan seluruh kolom yang sudah ada; tombol **Tampilkan semua** memulihkannya.
- Pengaturan hanya berlaku pada tampilan halaman saat ini; bukan konfigurasi database, identitas data, atau otorisasi API.

## Checklist QA (port 3002)
1. Setelah PR di-review, CI hijau, dan di-merge ke `main`, gunakan prosedur update QA yang biasa. Jangan sentuh port release 3001.
2. Login dengan akun QA berizin `stakeholders:read`, buka `/stakeholders`.
3. Pastikan semua kolom tampil secara default dan tombol **Kolom** dapat dioperasikan dengan mouse dan keyboard.
4. Sembunyikan **PIC**, **Aset Whitelist**, dan **Status**. Pastikan header **dan seluruh sel** terkait hilang tanpa menghilangkan Nomor, Stakeholder, atau Aksi.
5. Klik **Tampilkan semua**; pastikan kolom kembali dan tidak ada nomor yang berubah permanen.
6. Uji pencarian, sektor/status filter, sort, pagination, dan tombol Lihat/Arsipkan (pada data sintetis yang sah); semua tetap berfungsi.
7. Uji pada viewport sempit; dropdown tetap terbaca. Pastikan nilai Aset Whitelist tetap **Terbatas** bagi akun tanpa akses IP sesuai respons API, bukan karena kolom disembunyikan.
8. Refresh halaman: pilihan kolom kembali ke default (belum persisten). Tidak ada perubahan `schema.prisma`, migrasi, izin, atau tabel operasional.

## Kriteria penerimaan
- Semua tes manual di atas lulus pada lingkungan QA terpisah.
- CI lint, tests, typecheck, build, dan security scanning lulus.
- Menyembunyikan kolom hanya mengubah UI. Kontrol akses data tetap ditetapkan oleh API server.
