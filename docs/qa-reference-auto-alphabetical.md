# QA — Pilihan Formulir otomatis A–Z (tanpa Urutan)

## Perubahan
- Administrasi → Master Data → Pilihan Formulir tidak lagi meminta atau
  menampilkan kolom **Urutan**.
- Form hanya menampilkan Kode Teknis, Nama pilihan, dan Deskripsi.
- Lima dropdown operasional (Jenis Organisasi, Jenis Kegiatan,
  Environment VM, Operating System, dan Hypervisor) kini diurutkan
  berdasarkan **Nama/label (A–Z)**, dan **Kode** dipakai sebagai tie-breaker.
- Panel Administrasi menampilkan data secara alfabetis secara default,
  tetapi sort berdasarkan Nama/Kode/Status tetap tersedia di toolbar.
  Search, filter, Edit Kode, Nonaktifkan, dan Hapus tidak berubah.

## Kompatibilitas database

Kolom `reference_options.sortOrder` yang berasal dari migrasi lama
**tidak dihapus**. Aplikasi tidak lagi menggunakan nilainya untuk
mengurutkan daftar. Data lama dan seluruh kode/relasi operasional tetap
seperti semula. Create baru memakai default internal 0; tidak ada
kebutuhan menjalankan Prisma migration atau update massal.

Backend tetap dapat membaca nilai lama untuk kompatibilitas API,
tetapi antarmuka tidak mengirim `sort_order` lagi. Jangan jalankan
`DROP COLUMN` atau migrasi manual di QA maupun produksi.

## QA aman di port 3002

1. Hentikan proses Next.js QA port 3002 saja.
2. Pada `~/ctishub-masterdata-qa`, cek `git status --short`,
   `git fetch origin main`, dan `git merge --ff-only origin/main`.
   Jangan paksa merge atau reset jika ada perubahan lokal.
3. Jalankan `NODE_ENV=production npm run build`, lalu
   `./node_modules/.bin/next start -H 127.0.0.1 -p 3002`.
4. Login Admin QA, buka Master Data → Pilihan Formulir.
5. Periksa masing-masing kategori: form tambah dan edit tidak punya
   Urutan, dan tabel tidak punya kolom Urutan.
6. Periksa pilihan dropdown di Stakeholder, Kegiatan, dan VM sudah A–Z
   berdasarkan label, tidak menurut angka 0/10/20/30 lama.
7. Uji Cari, Filter, Urutkan Nama/Kode/Status, Edit Kode, dan Hapus
   pada satu baris sintetis dengan 0 pemakaian; pastikan proteksi
   kode bawaan `organization` tetap berlaku.
8. Jangan menyentuh layanan release port 3001 dan jangan migrasi DB.
