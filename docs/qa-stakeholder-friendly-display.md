# QA — Stakeholder: nama, label referensi, ikon tindakan, dan jarak panel

## Tujuan
- Kode teknis stakeholder tetap disimpan (`stakeholder_code`) dan masih searchable,
  tetapi tidak tampil di bawah nama pada tabel maupun di header profil.
- `name` adalah **Nama singkat / alias**; `legalName` adalah **Nama lengkap / resmi**.
  Kedua nilai tampil sebagai `KEMENKEU (Kementerian Keuangan)` bila berbeda.
  Field `legalName` sudah ada di API/Prisma; tidak diperlukan migrasi.
- `notes` tetap catatan operasional. Jangan otomatis mengubahnya menjadi
  nama resmi. Untuk data QA Kemenkeu lama, isi **Nama lengkap / resmi**
  melalui tombol Edit agar contoh tampil lengkap.
- `stakeholderType` tetap berisi kode Master Data seperti ORG001.
  Halaman profil menampilkan `label` aktif dari kategori
  `organization_type` melalui endpoint berizin `stakeholders:read`.
  Nilai yang tidak ditemukan tidak dipresentasikan sebagai kode mentah.
- Kolom aksi menggunakan ikon **mata** untuk Lihat Profil dan ikon
  **trash** untuk Arsipkan. Archive tetap soft delete dan memiliki
  konfirmasi; ikon trash bukan hapus permanen.
- Penataan jarak dan pemisah informasi utama, ringkasan status, CSIRT,
  serta tabel terbatas pada CSS Stakeholder.

## Checklist manual port 3002
1. Setelah review & CI hijau, merge PR, update QA dengan `git fetch` /
   `merge --ff-only`, build ulang, lalu restart Next.js QA saja.
2. Periksa tabel: hanya nama singkat (dan nama resmi jika ada), kode tidak
   muncul di bawah nama. Tombol mata/trash memiliki hover, label
   aksesibilitas, dan fokus keyboard.
3. Gunakan Edit profil data sintetis untuk mengisi nama resmi, tanpa
   mengganti Keterangan. Pastikan daftar dan profil menampilkan alias
   serta nama lengkap dengan format tanda kurung.
4. Jenis Organisasi tampil sebagai nama Master Data bukan ORG001;
   lakukan refresh setelah mengubah label di Master Data uji.
5. Verifikasi spasi teks terhadap garis di Informasi Utama, Ringkasan
   Status, catatan CSIRT, serta tabel untuk desktop/mobile dan dark/light.
6. Cancel archive harus mempertahankan record; confirm archive harus
   memindahkan ke arsip (bukan hard delete); tindakan Pulihkan tetap jalan.
7. Search nama resmi, alias, dan kode teknis tetap berfungsi. Filter, Sort,
   Pagination, dan permission tidak berubah.

## Batas
Tidak ada migrasi schema, perubahan data otomatis, grant permission, atau
akses ke instance release port 3001. Gunakan data sintetis QA.
