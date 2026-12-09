# JUSTCTIS — CTIS Hub

Workspace internal CTIS untuk profil stakeholder, progres implementasi, kegiatan dan kalender, Pusat Dokumen terhubung Nextcloud, serta administrasi operasional sesuai role dan fitur aktif.

## Panduan penggunaan

**[Baca Panduan Pengguna JUSTCTIS (Bahasa Indonesia)](docs/PANDUAN-PENGGUNA.md)**

Panduan mencakup registrasi stakeholder, unggah atau pemilihan file existing, metadata NDA/PKS, pemilihan NDA utama, reminder masa berlaku, rekonsiliasi file Nextcloud, impor kalender, troubleshooting dan checklist operasional.

Alur NDA yang berlaku pada checkpoint QA `ab8f17d`:

```mermaid
flowchart LR
    A["Pusat Dokumen: file NDA"] --> B["Relasi stakeholder"]
    B --> C["Metadata perjanjian dan status Final"]
    C --> D["Profil stakeholder: pilih NDA utama"]
    D --> E["Reminder masa berlaku"]
```

Status Final, masa berlaku Aktif, pemilihan NDA utama, dan persetujuan formal adalah kondisi yang berbeda. Dokumen existing tidak perlu diunggah ulang.

## Dokumentasi pengembangan

- [Aturan NDA utama (terbaru)](docs/qa-nda-primary-selection.md)
- [Pengaitan file existing](docs/qa-stakeholder-document-picker.md)
- [Siklus hidup dan identitas file](docs/qa-document-identity-lifecycle.md)
- [Impor kalender](docs/qa-calendar-ics-import.md)
- [Design System V3](docs/justctis-design-system-v3.md)
- [Arsitektur baseline](docs/ctis-management-final-v1.2/ARCHITECTURE.md)
- [Aturan pengembangan](AGENTS.md)

Repository ini bersifat internal. Jangan commit credential, data stakeholder nyata, NDA, file operasional atau hasil ekspor produksi. Fitur dan integrasi bergantung pada konfigurasi, izin dan persetujuan. Keuangan & Dinas masih Coming Soon pada checkpoint panduan.

## Pengembangan lokal dan verifikasi

Bagian berikut dipertahankan dari README bootstrap asli. Langkah setup ini merupakan baseline pengembangan lokal, **bukan** prosedur pemasangan database operasional, migrasi atau deployment QA terbaru. Untuk perubahan skema, ikuti panduan migrasi QA yang sesuai. Jangan arahkan perintah pengembangan lokal ke database produksi.

## Prerequisites

- Node.js 22.12 or newer
- npm 10 or newer
- Docker Engine with Docker Compose v2 (for local PostgreSQL)

## Local setup

1. Copy the example environment file: `cp .env.example .env`.
2. Install pinned dependencies: `npm ci`.
3. Start the local-only database: `docker compose up -d db`.
4. Confirm database health: `docker compose ps`.
5. Start the app: `npm run dev`.
6. Open `http://localhost:3000` and `http://localhost:3000/api/health`.

The Compose port binds to `127.0.0.1:5433` only. Placeholder credentials are strictly for a
local development database and must never be used outside it.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Historical bootstrap scope (CTIS-DEV-001)

The original CTIS-DEV-001 milestone was bootstrap-only. Its original scope restriction follows; it describes that historical milestone, not the current QA feature inventory.

This is CTIS-DEV-001 only. Do not add real CTIS data, authentication bypasses, workflow stages,
business-domain schemas, live Grafana access, or external integrations at this stage. See
`AGENTS.md` and `docs/ctis-management-final-v1.2/FIRST_CODING_TASK.md`.

