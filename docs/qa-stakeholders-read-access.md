# QA — Registrasi izin baca Stakeholder secara terisolasi

## Mengapa diperlukan?

Administrator QA dibuat melalui `qa:admin-setup` dan sengaja memiliki
**hanya lima permission Administrasi**. Menu Role & Permission hanya memuat
catatan permission yang sudah ada di database QA. Akibatnya,
`stakeholders:read` tidak bisa dipilih walaupun route Stakeholder terlihat
di sidebar. Akses server tetap ditolak dengan HTTP 403 (perilaku aman).

Jangan mengubah role `system:administrator` atau menjalankan perintah
`admin:grant-stakeholders` pada QA. Perintah lama dibatasi untuk database
development/demo dan bukan solusi QA.

## Lingkup perintah baru

`qa:register-stakeholders-read` hanya mendaftarkan **satu** item katalog:
`stakeholders:read` (Lihat Stakeholder). Tidak membuat user, role,
grant `role_permissions`, migrasi, data Stakeholder, ataupun hak baca NDA/IP.

Operator harus:
- Berada di worktree QA `~/ctishub-masterdata-qa`.
- Menggunakan `NODE_ENV=production`, lingkungan QA yang valid, PostgreSQL
  `ctis_app_qa@127.0.0.1:5432/ctis_management_qa`, dan `NEXTAUTH_URL`
  localhost port `3002`. Script memverifikasi target sebelum dan saat transaksi.
- Menggunakan terminal interaktif, menyediakan referensi audit, dan mengetik
  konfirmasi persis `REGISTER STAKEHOLDERS READ QA`.
- Menjalankan perintah hanya setelah PR terkait direview, CI sukses,
  dan sudah di-merge. QA harus memakai data sintetis, bukan produksi.

## Jalankan setelah merge

```bash
cd ~/ctishub-masterdata-qa
git status --short
git fetch origin main
git merge --ff-only origin/main
NODE_ENV=production npm run qa:register-stakeholders-read
```

Jangan menjalankan merge bila ada perubahan lokal yang belum disimpan.
Tidak perlu Prisma migration atau restart aplikasi untuk registrasi katalog;
bila halaman Role & Permission sudah terbuka, refresh agar opsi muncul.

## Buat akses minimum melalui UI

1. Login sebagai Administrator QA pada port `3002`.
2. Administrasi → Role & Permission → + Tambah Role:
   - **Kode**: `custom:qa_stakeholder_viewer`
   - **Nama**: `QA Stakeholder Viewer`
   - **Permission**: hanya `stakeholders:read`
3. Administrasi → Pengguna → + Tambah Pengguna. Buat akun sintetis dengan
   password aman, pilih role `QA Stakeholder Viewer`; jangan pilih role sistem.
4. Login sebagai pengguna QA baru, buka `/stakeholders`, dan verifikasi
   daftar/tabel serta filter. API daftar harus HTTP 200 untuk akun QA viewer,
   tetapi penambahan stakeholder dan API NDA/IP tanpa izin harus tetap 403.
5. Periksa Audit Log pada Administrator QA untuk registrasi katalog dan
   pembuatan role/pengguna. Akun lama yang tidak diberi role baru tetap 403.

## Larangan

- Jangan mengubah `system:administrator`, DB di luar QA, release port
  `3001`, atau memakai production data/secret.
- Jangan melakukan `INSERT` SQL manual ke `role_permissions`, memakai
  bypass RBAC, atau memberikan `stakeholder-nda:read` dan
  `stakeholder-ip:read` tanpa kebijakan akses yang disetujui.
- PR pengaturan kolom Stakeholder adalah perubahan UI terpisah; menu
  **Kolom** terlihat hanya setelah PR tersebut di-merge dan QA dibangun ulang.
