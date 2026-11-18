# CTIS Hub — Deployment History

Dokumen ini mencatat riwayat deployment CTIS Hub,
termasuk versi aplikasi, perubahan, pengujian,
hasil verifikasi, serta prosedur rollback.

## Deployment 001 — 18 November 2026

### Informasi Release

| Parameter | Keterangan |
|---|---|
| Tanggal | 18 November 2026 |
| Aplikasi | CTIS Hub / CTIS Management Web |
| Environment | Demo / Preview |
| Server | 10.12.10.76 |
| Repository | luxzerref/ctishub |
| Branch | main |
| Release commit | a73d3ed |
| Pull Request | #1 |
| Next.js | 15.5.29 |
| Prisma Client | 6.19.3 |
| Service | ctis-preview.service |
| Release directory | /home/misp/ctishub-release |
| Database target | ctis_management_demo |

### Ringkasan Perubahan

- Pembaruan Next.js dari 15.5.27 ke 15.5.29.
- Perbaikan pengujian integrasi Hermes.
- Perbaikan pemeriksaan navigasi Calendar.
- Penyesuaian kode endpoint template Stakeholder.
- Pembersihan kode yang tidak digunakan.
- Pembaruan beberapa dependency Prisma dan ESLint.
- Pemisahan audit keamanan dependency produksi
  dan development pada GitHub Actions.

### Hasil Quality Assurance

| Pemeriksaan | Hasil |
|---|---|
| npm ci | Berhasil |
| Prisma Client generation | Berhasil |
| ESLint | Lulus |
| TypeScript | Lulus |
| Unit tests | 202/202 lulus |
| GitHub Actions PR #1 | 6 checks lulus |

### Pelaksanaan Deployment

1. Mengambil perubahan terbaru dari GitHub main.
2. Membuat Git worktree release pada direktori terpisah.
3. Menghubungkan konfigurasi environment lokal.
4. Menginstal dependency dan generate Prisma Client.
5. Menjalankan pengujian QA.
6. Mengalihkan WorkingDirectory systemd ke release baru.
7. Me-restart ctis-preview.service.
8. Memverifikasi endpoint login.

Tidak ada migrasi database atau seed yang dijalankan
dalam prosedur deployment ini.

### Verifikasi Runtime

| Pemeriksaan | Hasil |
|---|---|
| Service systemd | active |
| WorkingDirectory | /home/misp/ctishub-release |
| Proses Next.js | v15.5.29 |
| GET /login | HTTP 200 |
| Error pada pemeriksaan journal terakhir | Tidak ditemukan |

Pada percobaan deployment awal, endpoint login
sempat belum tersedia ketika service baru dinyalakan.
Health check berikutnya berhasil.

Rollback manual sempat dilakukan selama pengujian.
Release baru kemudian diaktifkan kembali dan
mendapatkan HTTP 200.

Verifikasi menyeluruh seluruh fitur aplikasi
dan integrasi Hermes setelah aktivasi terakhir
belum terdokumentasi sebagai selesai.

### Catatan Keamanan

Audit dependency terakhir menunjukkan:

- Produksi: 0 high, 0 critical, 2 moderate.
- Seluruh dependency: 15 high, 2 moderate.

Temuan yang belum diselesaikan dilacak melalui:

https://github.com/luxzerref/ctishub/issues/2

Lulusnya GitHub Actions bukan berarti seluruh
kerentanan dependency sudah diperbaiki.

### Rollback

Direktori aplikasi sebelumnya dipertahankan:

/home/misp/JUST CTIS WEB/ctis-management

Rollback dilakukan dengan menghapus override:

~/.config/systemd/user/ctis-preview.service.d/30-release-working-directory.conf

Kemudian menjalankan:

```bash
systemctl --user daemon-reload
systemctl --user restart ctis-preview.service
```

Rollback aplikasi tidak otomatis memulihkan perubahan
data yang dilakukan setelah deployment.

### Referensi

- PR #1: https://github.com/luxzerref/ctishub/pull/1
- Security Issue #2:
  https://github.com/luxzerref/ctishub/issues/2

### Status

Deployment aplikasi: berhasil berdasarkan health check.

Validasi fungsional lengkap: belum dikonfirmasi.

---

## Template Deployment Berikutnya

### Deployment XXX — YYYY-MM-DD

| Parameter | Keterangan |
|---|---|
| Environment | |
| Server | |
| Release commit | |
| Pull Request | |
| Versi aplikasi | |
| Service | |
| Database target | |
| Operator deployment | |

### Perubahan

Tuliskan fitur, bug fix, dan pembaruan keamanan.

### Pengujian

Tuliskan hasil CI, unit test, dan validasi lainnya.

### Pelaksanaan

Tuliskan urutan deployment serta perubahan konfigurasi.

### Verifikasi

Tuliskan hasil health check dan pengujian fungsional.

### Rollback

Tuliskan langkah rollback dan apakah digunakan.

### Status Akhir

Successful / Rolled Back / Failed.
