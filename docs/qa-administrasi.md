# QA halaman Administrasi JUSTCTIS HUB (staging)

**Tujuan:** menguji tampilan dan API Administrasi tanpa menyentuh data asli.
Dokumen ini bukan instruksi untuk langsung mengubah server produksi.

## Prasyarat

- Buka server dari jaringan internal/VPN yang dapat mengakses JUSTCTIS HUB.
- Source code di staging sudah mencakup PR #6–#8 (`main` commit
  `755d27461f6177889b29ee9140c1e39864a92eab` atau lebih baru).
- Gunakan PostgreSQL staging terpisah. Buat backup sebelum migration atau
  perubahan data. Jalankan `npx prisma migrate status` untuk pemeriksaan
  sebelum `npx prisma migrate deploy`; kedua perintah ini HARUS menggunakan
  environment dan `DATABASE_URL` staging yang benar.
- Perubahan permission Administrasi diaktifkan oleh operator secara eksplisit;
  CLI `npm run admin:grant-management:demo` khusus database demo yang
  diperbolehkan, bukan jalan pintas untuk permission produksi.
- Siapkan satu admin QA dan satu akun non-admin sintetis di staging, tanpa
  memakai password/identitas pribadi yang dibagikan di chat.

## Tahap A — smoke test read-only tanpa login

Jalankan di mesin yang dapat mengakses port service staging:

```bash
cd /path/to/ctishub-staging
bash scripts/qa-admin-smoke.sh http://127.0.0.1:3001
```

Jika hanya tersedia HTTPS internal dengan sertifikat nonpublik:

```bash
# Hanya untuk pengujian endpoint yang sudah Anda percayai.
CTIS_SMOKE_INSECURE_TLS=1 bash scripts/qa-admin-smoke.sh https://10.12.10.76
```

Semua pemeriksaan seharusnya PASS: halaman /login HTTP 200, sedangkan API
Administrasi/Migrasi Excel tanpa sesi login harus HTTP 401. Script **tidak
melakukan perubahan** ke database, user atau role. Respons 404 untuk endpoint
Administrasi biasanya berarti source code belum terdeploy; 500 bisa berarti
konfigurasi atau koneksi DB belum siap; 403 berarti perlu memeriksa sesi,
permission, atau penanganan autentikasi.

## Tahap B — uji antarmuka (dari browser pada staging)

| No. | Langkah | Hasil yang diharapkan |
| --- | --- | --- |
| 1 | Login sebagai admin QA lalu buka `/admin` | Halaman tampil, bukan placeholder atau error |
| 2 | Buka Master Data | Panel Sektor dan Pilihan Formulir dapat memuat data |
| 3 | Tambahkan sektor uji `QA_SEKTOR` | Data muncul, kode unik dan tidak bisa diubah |
| 4 | Ubah label sektor uji, nonaktifkan | Label tersimpan, status nonaktif; data lama tidak dihapus |
| 5 | Buka Master Data > Jenis Organisasi, Jenis Kegiatan, VM | Pilihan aktif terlihat, tambah/edit/nonaktif berfungsi |
| 6 | Buka Role & Permission, buat role `custom:qa_viewer` | Role tersimpan dengan permission minimal tanpa hak admin |
| 7 | Buka Pengguna, buat akun sintetis dan pilih role QA | User muncul; kata sandi tidak ditampilkan kembali |
| 8 | Login akun QA dengan role viewer dan akses `/admin` | Akses ditolak; API administrasi harus HTTP 403 |
| 9 | Nonaktifkan user QA, uji sesi login lama | Sesi yang dicabut tidak bisa mengakses halaman terlindungi |
| 10 | Buka Audit Log | Perubahan sektor, role dan user tercatat dengan aktor/waktu |
| 11 | Buka Integrasi | Tombol menuju Hermes Telegram tersedia; jangan mengubah integrasi |
| 12 | Buka Migrasi Excel | Tab dan template hanya muncul untuk pengguna dengan permission impor; jangan mengunggah data asli pada tahap ini |

Untuk menguji perubahan role, lakukan melalui administrator *lain* yang
berwenang: user tidak boleh mengedit akun sendiri atau menaikkan hak
role yang sedang dipakainya. Role `system:administrator` tidak boleh bisa
diubah dari UI.

**Jangan membuat akun QA di server operasional** bila staging belum
terisolasi. Untuk uji kata sandi, gunakan sandi acak yang disimpan secara
aman; jangan tempel sandi ke log, tangkapan layar atau obrolan.

## Tahap C — hasil dan pembersihan

- Tandai setiap kasus A/B sebagai LULUS / GAGAL dan lampirkan bukti
  berupa status HTTP atau screenshot yang telah disamarkan.
- Verifikasi audit log dan data QA dengan hanya akun admin staging.
- Nonaktifkan akun/role/kode QA yang dibuat untuk uji; jangan menghapus
  secara langsung referensi yang pernah digunakan stakeholder.
- Jika ada kendala, kumpulkan *hanya* error code dan status, bukan cookie,
  token login, password, private key, atau isi `.env`.

**Kriteria lulus untuk deployment produksi:** pengujian API tanpa login,
pengujian akun admin/non-admin, penyimpanan Master Data, serta audit log harus
lulus di staging. CI GitHub saja tidak cukup membuktikan hal ini.
