# Workstream & Integration Plan — 3C (Full-scope V1)

**Ketetapan:** 1C workflow SOP custom (pending), 2A private VM, 3C **seluruh modul dalam satu rilis V1**. Rencana ini memungkinkan pengerjaan oleh banyak AI tanpa semua AI mengutak-atik database/schema yang sama.

## Aturan master sebelum mulai paralel

- Satu **Integrator/Tech Lead** (penanggung jawab manusia) menjadi satu-satunya pihak yang menyetujui perubahan `schema.prisma`, migration, OpenAPI, RBAC, dan global UI tokens.
- Branch setiap tiket (`feature/CTIS-xxx-*`) dan ownership file/folder. Jangan memberi satu tiket besar "buat CTIS Hub seluruhnya" ke lima AI.
- UI boleh bekerja pakai fixture sintetis yang **sesuai kontrak API**, bukan menciptakan field status sendiri.
- Setiap tiket menghasilkan patch/commit, screenshot jika UI, hasil lint/typecheck/tests nyata, dan rincian known issues. Jika tidak diuji → `NOT RUN`.
- Semua fitur *harus* terintegrasi/dites di V1; gate teknis bukan pergeseran modul ke V2.

## Jalur kritis

```mermaid
flowchart TD
 A[CTIS-DEV-001 Bootstrap repo & DB local] --> B[CI + UI tokens + architecture review]
 B --> C[OIDC/RBAC dan core API contract]
 B --> D[Workflow schema versi & database baseline]
 C --> E[Stakeholder API dan kegiatan]
 D --> E
 E --> F[Dashboard dan kalender dinamis]
 E --> G[Dokumen/NDA + feeds/IP/CSIRT/whitelist]
 C --> H[Keuangan & perjalanan dinas]
 C --> I[Aset & Grafana read-only]
 F --> J[Integrasi seluruh modul + dashboard full]
 G --> J
 H --> J
 I --> J
 J --> K[SOP resmi, FIN/SEC approval, Grafana riil, UAT]
 K --> L[Pentest, restore drill, release V1]
```

## AI per workstream

| AI / peran | Domain ownership | Contoh tiket | Input dependency | Minimum acceptance |
|---|---|---|---|---|
| AI-0 Integrator/Architect | ADR, schema global, kontrak API, branch merge | DEV-001, 006, 030 | Keputusan dan PRD final | migration/review konsisten; no hidden config |
| AI-1 Frontend UI | shell, design system, tabel, form, dashboard, kalender | 012, 013, 044, 053–055, 061–062 | core schema/API fixtures | responsive, aksesibel, no fake production metrics |
| AI-2 Backend stakeholder & workflow | sektor, entity, history, SOP versioned, KPI | 030–043, 050–052 | actor permissions dan schema | tidak hardcode stage; scoped queries; txn audit |
| AI-3 Kegiatan & dokumen | activities, task, NDA, surat, uploads | 060–074 | shared DB schema reviewed | private files, version/expiry, calendar consistent |
| AI-4 Feeds / IP / CSIRT | feed metadata, IP/CIDR, whitelist approval | 080–084 | stakeholder IDs, RBAC | CIDR valid, no firewall auto-change, no IDOR |
| AI-5 Keuangan & dinas | RAB, kas, expense, disbursement, SPJ | 100–105 | FIN-001 design; shared approval policy | ledger integer/decimal, maker-checker, reversal |
| AI-6 Infra & Grafana | inventory aset, services, health adapter | 090–092 | OPS-001 + read-only service access | secrets backend only, stale-aware health |
| AI-7 QA + Security | test matrix, UAT, backup/restore, pentest | 047, 056, 084, 105, 120–125 | semua integrasi bertahap | negative tests, dashboard reconcile, ledger reconcile |

**Penjadwalan:** workstream dapat berjalan paralel *setelah* kontrak schema/shared permission tiap domain diputuskan. Jangan jalankan tujuh AI yang semuanya menulis migration Prisma secara bersamaan. Jika GPU model lokal terbatas, jalankan job queue satu atau dua coding-agent aktif, gunakan model kuat hanya untuk schema/security/approval.

## Paket workstream per domain (kewajiban V1)

1. **UI & dashboard:** sidebar 8 kelompok, filter dinamis, chart sektor/tahun, tabel stakeholder, jadwal, kartu NDA dan server. Fitur kosmetik tidak menggantikan query nyata.
2. **Stakeholder:** CRUD, sektor, PIC, import/export, detail tab, workflow custom versioned, stage events, milestones, rekap.
3. **NDA & persuratan:** private storage, nomor, masa berlaku, reminder, riwayat, linked documents, audit.
4. **Feeds/IP/Whitelist/CSIRT:** metadata, CIDR validation, approval vs applied state, directory CSIRT, scope sensitif.
5. **Kegiatan/tugas/kalender:** rencana, PIC, personil, realisasi, dokumen hasil, notifications, event-to-stakeholder linking.
6. **Keuangan & perjalanan dinas:** anggaran, pengajuan, verifikasi, approval, pencairan (pencatatan), kas, SPJ, penugasan perjalanan.
7. **Aset & Grafana:** aset internal, server/VM/services, maintenance, link private Grafana, real read-only status adapter.
8. **Laporan & administrasi:** exports aman, dashboard snapshots, audit, role/master data, workflow admin sesuai SOP.

## Quality gates

| Gate | Tes konkret (harus bukti aktual) | Blokir rilis akhir |
|---|---|---|
| G0 | npm lint/typecheck/test/build, postgres health & API health | scaffold gagal dijalankan |
| G1 | auth route guard, permission negatives, workflow schema/test versi dummy | IDOR, session bypass |
| G2 | stakeholder create/edit/stage event → dashboard berubah; activity→calendar | grafik dummy, record bocor |
| G3 | NDA upload/download access, IP/whitelist approval, Grafana stale, travel + kas reconciliation | finance mismatch, token Grafana di browser |
| G4 | SOP-001 & SEC-001 & FIN-001 & OPS-001 dan import legacy diverifikasi | aturan bisnis belum sah |
| G5 | E2E semua modul + pentest, backup restore, UAT role | findings critical/high, restore gagal |
| Release V1 | SOP operasional, runbook, monitoring, rollback, training | fitur domain belum selesai |

## Tugas yang benar-benar aman dikerjakan sekarang

- `CTIS-DEV-001` repo/bootstrap (`FIRST_CODING_TASK.md`).
- Komponen desain murni/fixture sintetis (sesudah scaffold dan token desain stabil).
- Membaca SOP/menyusun permission matrix secara **offline** tanpa mengunggah data sensitif.
- Review arsitektur/kamus data dan menyusun contract tests tanpa token atau database riil.

## Jalur eskalasi untuk AI

Jika AI menemukan kolom `progress` yang belum jelas, aturan NDA spesifik, atau mekanisme pencairan, berhenti menebak. Buat `OPEN_QUESTION` dengan dampak, usulan skema yang tidak mengunci bisnis, dan penanggung jawab keputusan. Tidak ada AI yang boleh mengisi SOP-001/SEC-001/FIN-001 dari screenshot atau asumsi generik.

## Workstream integrasi tambahan V1.2

- **AI INT** memiliki adapters OpenCTI/MISP/Telegram/Discord, worker/dedupe/outbox dan metadata entity mappings; *bukan* autoritas untuk melepaskan data ke pihak ketiga.
- **AI FE** mengimplementasi `Administrasi > Integrasi & Otomasi` dan membuat sidebar `Stakeholder` sebagai direct link `/stakeholders` bukan group; satu tab `Aset IP & Whitelist` di profil.
- **AI ARCH/DB** menjadi satu-satunya pengelola manifest global, tabel integrasi dan migrasi.
- **AI SEC/QA** melakukan test negatif untuk channel sharing/TLP, webhook token, 401/403/429, retry/idempotency, IP masking dan role.
- **PO/OPS** perlu menutup INT-001/INT-002 sebelum adapter live dinyalakan; jangan kirim credential ke prompt AI.

**Urutan:** CTIS-DEV-001 tetap coding pertama. Setelah G0, integrasi registry/stub bisa dikerjakan paralel dengan FE table dan progres SOP. Provider live diuji hanya dalam lingkungan test yang disetujui dan harus lulus UAT sebelum rilis V1 lengkap.
