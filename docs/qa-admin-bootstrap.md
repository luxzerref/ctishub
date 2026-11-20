# Onboard Administrator untuk database QA terisolasi

Dokumen ini khusus QA JUSTCTIS HUB di mesin `misp`, **bukan** untuk
`ctis_management_dev`, `ctis_management_demo`, PostgreSQL produksi, atau
service port 3001. Prosedur memakai perintah dan pembatasan tersendiri;
`admin:bootstrap` dan `admin:grant-management` tetap dikunci ke
development/demo.

## Prasyarat

1. Database `ctis_management_qa` dibuat terpisah dengan login
   `ctis_app_qa` pada PostgreSQL `127.0.0.1:5432`.
2. `.env.production.local` di worktree `ctishub-masterdata-qa` memiliki
   `DATABASE_URL`, `NEXTAUTH_SECRET` (acak, minimum 32 karakter), dan
   `NEXTAUTH_URL=http://localhost:3002` untuk SSH tunnel.
   Jangan pernah commit atau mengirim file ini. Password dalam URL harus
   di-encode untuk karakter khusus.
3. `CTIS_IMPORT_WRITES_ENABLED` tidak bernilai `true`.
4. Skema migrasi Prisma di QA harus mutakhir sebelum bootstrap.
5. Jalankan dari terminal interaktif sebagai operator yang menguasai QA,
   bukan dari cron, layanan publik, atau deployment otomatis.

## Perbarui worktree QA tanpa menyentuh release

Jika ada perubahan lokal, tinjau dahulu; jangan menimpa perubahan yang belum
dicadangkan. Hentikan proses `next start` QA port 3002 melalui terminalnya
sebelum mengganti build, tetapi **jangan** restart service user systemd
`ctis-preview.service` yang menjalankan release lain pada port 3001.

```bash
cd ~/ctishub-masterdata-qa
git status --short
git fetch origin main
git merge --ff-only origin/main
npm ci
```

Perhatikan output migrasi: worktree terkini mungkin memuat migrasi tambahan
dibanding commit QA lama `444c57a`.

## Terapkan hanya migrasi QA yang tertinggal

```bash
cd ~/ctishub-masterdata-qa
NODE_ENV=production node - <<'NODE'
const { loadEnvConfig } = require('@next/env');
const { spawnSync } = require('node:child_process');
loadEnvConfig(process.cwd(), false);
const raw = process.env.DATABASE_URL;
if (!raw) throw new Error('Missing DATABASE_URL');
const url = new URL(raw);
if (url.hostname !== '127.0.0.1' ||
    decodeURIComponent(url.username) !== 'ctis_app_qa' ||
    decodeURIComponent(url.pathname.slice(1)) !== 'ctis_management_qa') {
  throw new Error('STOP: Not the isolated QA PostgreSQL target');
}
const result = spawnSync('./node_modules/.bin/prisma',
  ['migrate','deploy'], { env: process.env, stdio: 'inherit' });
process.exit(result.status ?? 1);
NODE
```

## Buat administrator dan grant permission QA

```bash
cd ~/ctishub-masterdata-qa
NODE_ENV=production npm run qa:admin-setup
```

Script ini meminta **email akun QA**, **nama tampilan**, **nomor tiket/audit**,
serta konfirmasi persis `SETUP ctis_management_qa`. Pada database QA baru,
masukkan password admin minimal 12 karakter di prompt tersembunyi; jangan
tempel password ke shell history, tiket, atau obrolan.

Script menolak database/user lain, koneksi database non-loopback, URL auth
selain localhost port 3002, secret yang tidak tersedia, sesi noninteraktif,
dan database QA yang sudah berisi akun selain admin yang dimaksud.

Akun hanya memperoleh 5 permission Administrasi:
`administration:read`, `administration:manage-master-data`,
`administration:manage-users`, `administration:manage-roles`,
dan `administration:audit-read`. Tidak ada permission impor Excel atau
manajemen infrastruktur yang diberikan otomatis. Setiap grant tercatat di
`audit_logs`.

## Build dan jalankan QA

```bash
cd ~/ctishub-masterdata-qa
NODE_ENV=production npm run build
./node_modules/.bin/next start -H 127.0.0.1 -p 3002
```

Dari terminal server lain:

```bash
bash /tmp/ctis-admin-smoke.sh http://127.0.0.1:3002
```

Lalu dari laptop/operator melalui SSH tunnel:

```bash
ssh -L 3002:127.0.0.1:3002 misp@10.12.10.76
```

Buka `http://localhost:3002/login` dan gunakan akun QA yang baru
dibuat. Jika login tak bertahan, periksa `NEXTAUTH_URL`, browser cookies
khusus localhost, `NODE_ENV`, dan log proses port 3002 tanpa memaparkan
kredensial atau secret. Setelah masuk, buka `/admin`, uji Master Data
dengan data sintetis, Role & Permission, Pengguna, dan Audit Log.

**Jangan menyalin akun, password, data nyata, atau secret dari demo/produksi
untuk QA.**

## Memberikan akses baca Stakeholder kepada akun QA terpisah

Bootstrap di atas sengaja hanya membuat lima permission Administrasi. Untuk
pengujian tabel Stakeholder, permission `stakeholders:read` perlu **diregistrasi**
secara eksplisit sebelum membuat role kustom. Gunakan prosedur terisolasi
di [QA akses baca Stakeholder](qa-stakeholders-read-access.md).

Registrasi tidak mengubah permission role sistem, tidak membuat akun baru,
dan tidak otomatis memberikan akses bisnis kepada administrator.

## Opsi admin QA untuk pengujian semua modul

Jika pengujian lintas modul membutuhkan katalog permission lengkap dan akses penuh
untuk satu administrator QA, ikuti prosedur terisolasi di
[QA akses penuh Administrator](qa-admin-full-permissions.md). Operasi ini opsional,
membutuhkan referensi audit serta konfirmasi eksplisit, dan tidak berlaku untuk produksi.
