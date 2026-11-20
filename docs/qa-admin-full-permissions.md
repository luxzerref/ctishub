# QA — Semua permission dan akses penuh Administrator QA

## Alasan
`qa:admin-setup` sengaja hanya memberikan lima izin Administrasi.
Aplikasi `/stakeholders` tetap memerlukan `stakeholders:read` dan tidak
mengenal wildcard role `system:administrator`. Form Role & Permission hanya
menampilkan kode yang sudah didaftarkan dalam database QA.

## Batas operasional
Perintah `qa:enable-admin-full-access` merupakan operasi **opsional,
eksplisit, dan hanya untuk QA**. Operator perlu memahami bahwa ini
memberikan akses terhadap semua modul yang didukung, termasuk NDA, IP,
kredensial VM, pengimporan, dan akun Hermes jika tersedia.

- Target terkunci: PostgreSQL `ctis_app_qa@127.0.0.1:5432/ctis_management_qa`.
- `NODE_ENV=production` diwajibkan untuk mode build QA, bersama
  `NEXTAUTH_URL=http://localhost:3002` dan secret QA.
- Permintaan hanya valid di terminal interaktif, meminta email admin QA
  untuk memverifikasi target, referensi audit, serta konfirmasi literal.
- Hanya satu role `system:administrator` aktif dengan satu pengguna aktif
  yang cocok emailnya yang dapat menerima grant.
- Tidak ada perubahan role kustom, account baru, data stakeholder,
  migrasi DB atau perubahan production; tidak mengubah route/API policy.
- Pembaruan permission membatalkan sesi lama melalui `sessionVersion`;
  login ulang di QA diperlukan.
- Ketika tidak ada perubahan, operasi bersifat idempoten.

## Sumber katalog
Katalog memakai kode dari `grant-admin-management.ts` yang kini dipecah
ke `src/modules/auth/permission-catalog.ts`, ditambah
`integrations:hermes:link` yang dipakai oleh API administrasi.
Jumlah katalog saat implementasi: **40 permission** (5 Administrasi,
34 bisnis, 1 integrasi). Daftar ini berasal dari kode repository, bukan
dump DB pada port 3001; kesetaraan tepat dengan instance 3001 **belum
diverifikasi**. Kode permission tidak boleh dibuat secara spekulatif.

## Langkah setelah PR lolos review keamanan, CI dan merge
Jalankan di terminal server QA, bukan di laptop:

```bash
cd ~/ctishub-masterdata-qa
git status --short
git fetch origin main
git merge --ff-only origin/main
NODE_ENV=production npm run qa:enable-admin-full-access
```

Saat diminta, masukkan email login administrator QA (bukan password),
referensi audit misalnya `QA-ALL-PERMISSIONS-001`, dan frasa:

```text
ENABLE FULL QA ADMIN ACCESS
```

Tidak perlu restart server untuk memperbarui role-permission yang tersimpan
di database. Tetapi logout/login wajib setelah grant baru, karena sesi lama
dicabut. Refresh halaman Administrasi → Role & Permission untuk melihat
semua pilihan permission. Pada UI, role `system:administrator` tetap
**terkunci** dari penyuntingan sebagai perlindungan. Untuk mengatur izin
per role, buat/edit role `custom:` dan tetapkan ke akun QA yang berbeda.

## QA wajib
1. Administrator QA login ulang dan dapat membuka Dashboard, Stakeholder,
   Kegiatan, dan Administrasi; endpoint API masing-masing tetap menjalankan
   pengecekan sesi/permission.
2. Form Role & Permission memperlihatkan seluruh 40 pilihan yang tercatat
   di katalog.
3. Role kustom `custom:qa_stakeholder_viewer` dengan `stakeholders:read`
   hanya dapat membaca Stakeholder; tidak bisa mengakses NDA/IP tanpa grant.
4. Audit Log mencatat `administration.permissions.qa_full_access_granted`
   dengan referensi operator dan jumlah grant.
5. Data pada database QA wajib sintetis dan port 3001 tidak disentuh.

Jangan menggunakan perintah ini untuk memberikan akses penuh administrator
production. Matriks akses final dan klasifikasi menunggu SEC-001.
