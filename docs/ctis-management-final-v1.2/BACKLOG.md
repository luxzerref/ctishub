# Implementation Backlog V1.2 — Semua Modul Dalam Satu Rilis

**Status:** rencana; semua checkbox sengaja belum dicentang. **Jangan** melaporkan selesai hanya karena AI menghasilkan kode: harus lulus acceptance + test + code review.

## Legenda
- `P0` = fondasi atau integrasi yang perlu didahulukan di target V1.
- `P1` = domain bisnis lengkap yang boleh dikembangkan paralel setelah kontrak siap; **WAJIB V1**.
- `P2` = pekerjaan integrasi kompleks/opsional yang dikerjakan belakangan; jika wajib menurut PRD tetap **WAJIB V1**. Label prioritas **BUKAN** versi rilis.
- Owner: `PO` pemilik proses manusia; `ARCH` arsitek/integrator; `FE` UI; `BE` DB/API; `SEC` keamanan; `QA` penguji; `OPS` deploy.
- `Dep` = tiket pendahulu yang perlu selesai. Tahapan boleh paralel jika dependensi telah beres.

## Roadmap gates

| Gate | Hasil yang bisa didemonstrasikan | Prasyarat |
|---|---|---|
| G0 — V1 scope + scaffold | keputusan 1C/2A/3C, repo dan toolchain berjalan; SOP dan role business belum perlu final | CTIS-DEV-001 |
| G1 — Security + core contracts | auth, role policy, workflow versioning, DB, audit, design system & CI | G0 + data classification |
| G2 — CTIS core slice | stakeholder CRUD + progress engine dummy + dashboard dinamis + kegiatan | G1 |
| G3 — All-domain integration | NDA/surat, feeds/IP/CSIRT/whitelist, aset/Grafana, RAB/kas/dinas, laporan tersambung | G2 + domain contracts |
| G4 — SOP and business sign-off | SOP resmi, approval keuangan, mapping data lama dan Grafana source disahkan | G3 + SOP-001/SEC-001/FIN-001/OPS-001 |
| G5 — Hardening | semua modul diuji end-to-end, pentest, backup/restore, user acceptance | G4 |
| G6 — Release internal V1 | semua FR lengkap, critical/high ditutup, rollback & training | G5 |

## EPIC 00 — Product & Governance (PO/ARCH/SEC)
- [ ] **CTIS-001 [P0][PO]** Terima dan sahkan **SOP-001**: tahapan custom, transisi, milestone, otorisasi, titik capaian per tahun. Dep: tidak ada; **tidak memblokir CTIS-DEV-001**. **AC:** SOP dan mapping legacy ditandatangani pemilik proses.
- [ ] **CTIS-002 [P0][PO]** Tetapkan klasifikasi data: NDA, IP, keuangan, dokumen, log. Dep: tidak ada. **AC:** matriks klasifikasi+otorisasi tersedia.
- [ ] **CTIS-003 [P0][PO]** Tetapkan 6 role awal dan hak operasi CRUD/export/approve per domain. Dep: CTIS-002. **AC:** matriks role disetujui.
- [ ] **CTIS-004 [P0][PO]** Kumpulkan sumber legacy, sektor, progress, daftar PIC, format surat/NDA dan contoh dummy. Dep: tidak ada. **AC:** data dictionary dipetakan ke kolom real.
- [ ] **CTIS-005 [P0][ARCH]** Kunci baseline scope PRD V1.2 + tandai detail SOP/role/keuangan sebagai open items; perubahan lewat ADR. Dep: keputusan 1C/2A/3C tersedia. **AC:** semua AI membaca PRD_FINAL & DECISIONS; SOP nyata tetap BLOCKED hingga CTIS-001.
- [ ] **CTIS-006 [P0][ARCH]** Finalkan standar API/error/pagination & kontrak core; ratifikasi kontrak setiap domain sebelum koding paralel. Dep: CTIS-005. **AC:** OpenAPI core/decision log direview FE/BE/SEC.

## EPIC 01 — Repo, UI foundation, CI (ARCH/FE/OPS)
- [ ] **CTIS-DEV-001 [P0][ARCH/OPS]** Bootstrap repo private Next.js/TypeScript + PostgreSQL dev private + Prisma baseline + pixel-grid cosmic + lint/test/build + healthcheck. Dep: **tidak bergantung SOP**, detail `FIRST_CODING_TASK.md`. **AC:** seluruh perintah setup/test pada tiket lulus, tanpa hardcoded SOP/secret.
- [ ] **CTIS-012 [P0][FE]** Implement token CSS cosmic, pixel grid halus, typographic scale dan komponen UI. Dep: CTIS-DEV-001. **AC:** story/demo komponen + mobile.
- [ ] **CTIS-013 [P0][FE]** AppShell sidebar/topbar/breadcrumb/skeleton/empty/error. Dep: CTIS-012. **AC:** navigasi keyboard & mobile drawer.
- [ ] **CTIS-014 [P0][OPS]** CI lint/typecheck/unit/build, secret scanner & dependency scanner. Dep: CTIS-DEV-001. **AC:** pull request gagal saat lint/test gagal.
- [ ] **CTIS-015 [P0][FE]** Struktur route 8 grup menu dan role-aware navigation. Dep: CTIS-013, CTIS-022. **AC:** unauthorized menu tidak muncul; API tetap dicek server.

## EPIC 02 — Auth & security platform (BE/SEC)
- [ ] **CTIS-020 [P0][BE]** Integrasikan OIDC SSO (atau IdP privat yang disetujui) dan sesi aman. Dep: CTIS-DEV-001, CTIS-003. **AC:** login/logout/expired session diuji.
- [ ] **CTIS-021 [P0][BE]** User, role, permission, assignment & seed peran sintetis. Dep: CTIS-020. **AC:** permission codes dapat diuji di backend.
- [ ] **CTIS-022 [P0][SEC/BE]** Authorization server-side pada route/service/resource; default deny. Dep: CTIS-021. **AC:** IDOR/BOLA dan privilege escalation negative tests lulus.
- [ ] **CTIS-023 [P0][BE]** Structured audit logger (CRUD, stage, export, sensitive docs, admin). Dep: CTIS-022. **AC:** actor, resource, timestamp, result tersedia tanpa secrets.
- [ ] **CTIS-024 [P0][SEC]** Security headers, CSRF/session, rate-limit dan log redaction. Dep: CTIS-020. **AC:** security checklist tertutup.

## EPIC 03 — PostgreSQL, reference data, migration (BE)
- [ ] **CTIS-030 [P0][BE]** Prisma/PostgreSQL migrations: user/role/sectors/stakeholders/**workflow definitions, versions, stages, transitions, instances, events**/milestones. Dep: CTIS-006. **AC:** migrate/rollback strategy ditulis.
- [ ] **CTIS-031 [P0][BE]** Master data sektor, **template workflow DEMO berversi** dan referensi status; seed dummy tanpa data internal atau stage SOP palsu. Dep: CTIS-030. **AC:** admin dapat mengelola master/taksonomi dan workflow DEMO tanpa enum progress hardcoded.
- [ ] **CTIS-032 [P0][BE]** Unit validasi duplikat stakeholder, jenis data/tahun/sector FK. Dep: CTIS-030. **AC:** invalid input menghasilkan error terstruktur.
- [ ] **CTIS-033 [P0][BE]** Import CSV/XLSX stage 1: dry-run/preview/mapping/duplikat/upsert/report. Dep: CTIS-030, CTIS-032, CTIS-004. **AC:** import ulang idempoten, ada laporan gagal per baris.
- [ ] **CTIS-034 [P0][QA]** Rekonsiliasi legacy total/stage/sektor, sampling dan format tanggal. Dep: CTIS-033. **AC:** mismatch dilaporkan, tidak ditutup diam-diam.

## EPIC 04 — Stakeholder vertical slice (BE/FE/QA)
- [ ] **CTIS-040 [P0][BE]** API list/detail stakeholder: paging, sorting allowlist, multi-filter dan scope. Dep: CTIS-030, CTIS-022. **AC:** P95 beban pilot diukur; no unauthorized row leak.
- [ ] **CTIS-041 [P0][BE]** API create/edit/archive stakeholder + uniqueness/validation/audit. Dep: CTIS-040, CTIS-023. **AC:** 4xx untuk data salah/tanpa hak.
- [ ] **CTIS-042 [P0][BE]** State machine versioned: validasi transisi stage_id, optimistic locking dan append stakeholder_stage_events. Dep: CTIS-041. **AC:** stage dan riwayat konsisten saat error.
- [ ] **CTIS-043 [P0][BE]** Milestone/checklist dari workflow versioned; aturan riil menunggu SOP-001, data demo saja sampai disahkan. Dep: CTIS-042. **AC:** dapat menyelesaikan milestone tanpa mengubah stage otomatis kecuali aturan disetujui.
- [ ] **CTIS-044 [P0][FE]** Stakeholder **DIRECT sidebar → tabel**: filter, column chooser, search, sort, pagination; klik nama/baris → profil. Dep: CTIS-040, CTIS-012. **AC:** tidak ada submenu stakeholder; filter deep-link dan empty/error state.
- [ ] **CTIS-045 [P0][FE]** Form tambah/edit dengan Zod, konflik/duplikat, PIC dan sektor. Dep: CTIS-041, CTIS-044. **AC:** pesan validasi dan cancel unsaved changes.
- [ ] **CTIS-046 [P0][FE]** Detail stakeholder dengan Profil, Progress, NDA/Persuratan, **Aset IP & Whitelist satu tab**, Feeds, CSIRT, Kegiatan, Riwayat; semua tab wajib selesai V1. Dep: CTIS-042, CTIS-043, CTIS-045. **AC:** seluruh data berasal API bukan hardcode.
- [ ] **CTIS-047 [P0][QA]** E2E stakeholder create → progress → audit → update list. Dep: CTIS-046. **AC:** test automated lulus dengan seeded data.

## EPIC 05 — Dashboard referensi (BE/FE/QA)
- [ ] **CTIS-050 [P0][BE]** `dashboard/summary` total + stage_id/label dynamic dari workflow versioned serta kategori unmapped. Dep: CTIS-040 (demo); SOP-001 untuk sign-off produksi. **AC:** jumlah count stage + unmapped = total dalam workflow/scope yang sama; tidak double-count NDA/IP.
- [ ] **CTIS-051 [P0][BE]** `dashboard/sectors` dan `dashboard/implementation-years`, definisi capaian tahun dari SOP tervalidasi. Dep: CTIS-050. **AC:** 1 sektor utama; implementasi per tahun dari tanggal/tahun legacy tervalidasi.
- [ ] **CTIS-052 [P0][BE]** `dashboard/agenda` dan query dashboard table dengan filter global. Dep: CTIS-050, CTIS-060. **AC:** scope + filter konsisten.
- [ ] **CTIS-053 [P0][FE]** Filter bar Progress stage_id/workflow_version_id dinamis/Sektor/Stakeholder/Tahun/Reset dengan URL state. Dep: CTIS-050, CTIS-012. **AC:** reset benar, reload mempertahankan URL filter.
- [ ] **CTIS-054 [P0][FE]** KPI + horizontal sector chart + yearly chart. Dep: CTIS-051, CTIS-053. **AC:** loading/empty/error dan tooltip tanpa data palsu.
- [ ] **CTIS-055 [P0][FE]** Stakeholder progress table dan agenda layout screenshot. Dep: CTIS-052, CTIS-054. **AC:** tabel, chart, KPI semuanya sesuai filter.
- [ ] **CTIS-056 [P0][QA]** E2E filter, reset, click chart drill-down & reconciliation. Dep: CTIS-055. **AC:** tidak ada beda angka antara chart, KPI, table.

## EPIC 06 — Kegiatan, kalender, tugas (BE/FE)
- [ ] **CTIS-060 [P0][BE]** Schema & API kegiatan, participant stakeholder dan PIC; validasi tanggal. Dep: CTIS-030, CTIS-022. **AC:** relasi N:M valid.
- [ ] **CTIS-061 [P0][FE]** Create/edit/list kegiatan dan penanggung jawab. Dep: CTIS-060. **AC:** validasi dan status feedback.
- [ ] **CTIS-062 [P0][FE]** Kalender bulan/minggu/list & filter sektor/PIC. Dep: CTIS-061. **AC:** WIB benar, kegiatan tampil sinkron list & dashboard.
- [ ] **CTIS-063 [P0][BE/FE]** Tugas/checklist & hasil kegiatan/notula metadata. Dep: CTIS-060. **AC:** tugas mengikuti kegiatan & penanggung jawab.
- [ ] **CTIS-064 [P1][BE/FE]** Approval kegiatan, konflik jadwal, reminder dan recurring. Dep: CTIS-063. **AC:** histori approval dan notifikasi aman.

## EPIC 07 — NDA, dokumen, persuratan (BE/FE/SEC)
- [ ] **CTIS-070 [P1][BE]** NDA schema, nomor unik scoped, masa berlaku, histori perpanjangan. Dep: CTIS-030, CTIS-002. **AC:** NDA valid/expired dihitung dari tanggal.
- [ ] **CTIS-071 [P1][BE/SEC]** Private object storage + scan/size/type validation + signed download. Dep: CTIS-022. **AC:** bukan file publik dan ada test akses gagal.
- [ ] **CTIS-072 [P1][FE]** Register NDA, tab NDA stakeholder, expiry filter. Dep: CTIS-070, CTIS-071. **AC:** linked register-detail; unduhan berizin.
- [ ] **CTIS-073 [P1][BE/FE]** Persuratan masuk/keluar dan relasi kegiatan/stakeholder. Dep: CTIS-071. **AC:** pencarian nomor/perihal/jenis.
- [ ] **CTIS-074 [P1][BE]** Notifikasi NDA 90/30/7 hari konfigurabel. Dep: CTIS-072. **AC:** tidak spam, idempotent.

## EPIC 08 — CTI feeds / CSIRT / IP / whitelist (BE/FE/SEC)
- [ ] **CTIS-080 [P1][BE/FE]** Metadata feed reports + status validasi + link referensi. Dep: CTIS-046. **AC:** tidak mengimpor raw IOC tanpa desain terpisah.
- [ ] **CTIS-081 [P1][BE/FE]** CSIRT stakeholder: status keberadaan, kontak dan verifikasi. Dep: CTIS-046. **AC:** status lebih kaya dari satu boolean.
- [ ] **CTIS-082 [P1][BE/FE]** IP/CIDR assets terhubung stakeholder dan muncul di **satu tabel Aset IP & Whitelist** dalam detail stakeholder, validasi IPv4/IPv6, duplikat/overlap warning. Dep: CTIS-022. **AC:** akses restricted.
- [ ] **CTIS-083 [P1][BE/FE]** Whitelist request, review, keputusan, expiry/revoke, histori, agregat badge **dalam tabel Aset IP & Whitelist di profil**, bukan sidebar. Dep: CTIS-082. **AC:** tanpa aksi firewall otomatis; pemisahan pemohon/reviewer.
- [ ] **CTIS-084 [P1][SEC/QA]** Negative test akses NDA/IP/feed, export dan approval. Dep: CTIS-083. **AC:** role non-izin tidak bisa lewat API.

## EPIC 09 — Aset CTIS & Grafana (BE/FE/OPS)
- [ ] **CTIS-090 [P1][BE/FE]** Inventaris aset CTIS dan pemeliharaan. Dep: CTIS-030. **AC:** aset CTIS bukan IP stakeholder.
- [ ] **CTIS-091 [P1][BE/FE]** Katalog layanan/server + private Grafana link. Dep: CTIS-090. **AC:** owner/status/last checked jelas.
- [ ] **CTIS-092 [P1][BE/OPS]** **WAJIB V1** backend read-only health integration + caching + stale detection. Dep: CTIS-091. **AC:** secrets hanya server, status unknown != down.
- [ ] **CTIS-093 [P2][SEC]** **OPSIONAL (tidak memblokir V1)** risk review sebelum embed iframe Grafana bila dibutuhkan. Dep: CTIS-092. **AC:** OIDC, origin/cookie, X-Frame dan clickjacking diuji.

## EPIC 10 — Keuangan / perjalanan dinas (BE/FE/PO)
- [ ] **CTIS-100 [P0][PO]** **WAJIB V1** finalkan proses persetujuan RAB, dinas, kas dan SPJ sesuai FIN-001. Dep: CTIS-003. **AC:** otorisasi dan format resmi disahkan.
- [ ] **CTIS-101 [P1][BE]** **WAJIB V1** schema budgets/budget_items/ledger/travel/approval. Dep: CTIS-100. **AC:** nominal integer/decimal presisi, non-delete ledger.
- [ ] **CTIS-102 [P1][FE]** **WAJIB V1** Form RAB + kalkulasi/print/approval. Dep: CTIS-101. **AC:** role approval terpisah.
- [ ] **CTIS-103 [P1][BE/FE]** **WAJIB V1** Realisasi/pencairan/bukti/rekonsiliasi kas. Dep: CTIS-101. **AC:** audit setiap koreksi.
- [ ] **CTIS-104 [P1][BE/FE]** **WAJIB V1** Surat tugas/perjalanan dinas/SPJ terhubung kegiatan. Dep: CTIS-103. **AC:** lampiran dan timeline dapat ditelusuri.
- [ ] **CTIS-105 [P1][SEC/QA]** **WAJIB V1** Test fraud/approval bypass, hitung saldo, batas akses. Dep: CTIS-104. **AC:** tanpa data/nominal tidak sah.

## EPIC 11 — Laporan, ekspor & reminder (BE/FE)
- [ ] **CTIS-110 [P1][BE/FE]** Rekap stakeholder/status/tahun, kegiatan dan NDA. Dep: CTIS-055, CTIS-072. **AC:** filter dan total cocok database.
- [ ] **CTIS-111 [P1][BE/FE]** Export CSV/XLSX dengan policy, scope, audit; PDF jika memang perlu. Dep: CTIS-023, CTIS-110. **AC:** tidak ekspor kolom di luar izin.
- [ ] **CTIS-112 [P1][BE/FE]** In-app notifications + rule reminders, dedup/idempotency. Dep: CTIS-074, CTIS-063. **AC:** tidak membuka data rahasia.

## EPIC 12 — Quality, deploy & handover (QA/SEC/OPS/PO)
- [ ] **CTIS-120 [P0][QA]** Unit/integration/E2E core workflow, snapshot contract API, fake data. Dep: CTIS-047, CTIS-056. **AC:** test report & coverage di CI.
- [ ] **CTIS-121 [P0][SEC]** Threat model dan pentest alur IDOR, auth, file, injection, export, approval. Dep: CTIS-120. **AC:** risiko kritis/tinggi diperbaiki sebelum produksi.
- [ ] **CTIS-122 [P0][OPS]** Staging privat, observability/logging, migrations & backup/restore trial. Dep: CTIS-014, CTIS-030. **AC:** restore benar-benar diuji.
- [ ] **CTIS-123 [P0][PO/QA]** **UAT semua modul V1** admin, koordinator, PIC, operator, petugas keuangan, viewer, NDA/IP/Grafana dan transaksi. Dep: CTIS-121, CTIS-122, CTIS-105, CTIS-125, CTIS-112, CTIS-141 dan SOP-001/SEC-001/FIN-001/OPS-001/INT-001. **AC:** UAT semua FR01-FR12 tertandatangani.
- [ ] **CTIS-124 [P0][OPS]** Production release controlled, rollback plan, user training, SOP support. Dep: CTIS-123 dan full Go/No-Go PRD_FINAL §10. **AC:** runbook, rollback, training dan pemilik operasional jelas.
- [ ] **CTIS-125 [P1][QA]** UAT NDA/IP/feeds/Grafana **wajib lulus sebelum satu release V1**. Dep: CTIS-084, CTIS-092. **AC:** test akses/approval dan health riil/stale Grafana lulus.

## EPIC 13 — Modular Extensibility & Integration Hub (BE/FE/INT/SEC/OPS) — WAJIB TARGET V1

- [ ] **CTIS-130 [P0][ARCH/BE]** Integration registry, manifest API/menu, mode capability dan sanitized health. Dep: CTIS-DEV-001, CTIS-006, CTIS-022. **AC:** Module/nav registry audited; enable/disable plus role check; no secrets.
- [ ] **CTIS-131 [P0][SEC/OPS]** Secret-reference handling, outbound egress allowlist, provider TLS/error sanitization. Dep: CTIS-130, CTIS-002, CTIS-014. **AC:** No keys in client/log/PR; check security network controls.
- [ ] **CTIS-132 [P0][BE/OPS]** Transactional outbox, integration worker, retry/dedupe/backoff/dead-letter. Dep: CTIS-130, CTIS-030. **AC:** Exactly-once logical delivery per route via idempotency, replay-safe tests.
- [ ] **CTIS-133 [P1][INT/BE]** OpenCTI GraphQL read-only adapter plus metadata/external links. Dep: CTIS-130, CTIS-131, CTIS-132. **AC:** Mock + versioned provider contract and real sandbox when INT-001 approved.
- [ ] **CTIS-134 [P1][INT/BE]** MISP REST read-only adapter plus mapping/duplicate protection. Dep: CTIS-130, CTIS-131, CTIS-132. **AC:** Mock + source-of-truth guard; no duplicate MISP/OpenCTI feeds.
- [ ] **CTIS-135 [P1][INT/BE]** Telegram outbound notification adapter and approved template/routing. Dep: CTIS-131, CTIS-132, CTIS-140. **AC:** Dummy notification to approved sandbox; dedup, 429, data redaction.
- [ ] **CTIS-136 [P1][INT/BE]** Discord outbound webhook notification adapter and mention sanitization. Dep: CTIS-131, CTIS-132, CTIS-140. **AC:** Sandbox channel only, no sensitive data, 429/5xx retry.
- [ ] **CTIS-137 [P1][FE]** Administrasi > Integrasi & Otomasi cards, logs, status and authorized test button. Dep: CTIS-013, CTIS-130. **AC:** No tokens exposed; disabled/error/ready clear in mobile/desktop.
- [ ] **CTIS-138 [P1][FE/BE]** Stakeholder Feeds tab external OpenCTI/MISP metadata links. Dep: CTIS-046, CTIS-133, CTIS-134. **AC:** Links mapped/authorized, no duplicate IOC payload.
- [ ] **CTIS-139 [P0][SEC/QA]** Integration contract/security tests, failure+replay+redaction+SSRF negatives. Dep: CTIS-133, CTIS-134, CTIS-135, CTIS-136. **AC:** Negative test 401/403/429, circuit outage, no secret leaks.
- [ ] **CTIS-140 [P0][PO/SEC/BE]** Classification-aware notification routes, allowlist destinations and disable switch. Dep: CTIS-002, CTIS-003, CTIS-130. **AC:** Restricted events blocked by default; policy decision audited.
- [ ] **CTIS-141 [P0][PO/QA/OPS]** UAT of all approved live integrations against test instances/channels. Dep: CTIS-139, CTIS-137, INT-001, OPS-001. **AC:** Real approved test passed, retry/dedup and rollback review.
- [ ] **CTIS-142 [P1][ARCH/QA]** Extensibility guide plus stable module/connector manifest contract tests. Dep: CTIS-015, CTIS-006. **AC:** Example feature added without changing core auth or breaking menu.

## Coding pertama — keputusan 1C/2A/3C

**CTIS-DEV-001** adalah pekerjaan coding pertama, aman dikerjakan **sekarang** tanpa SOP. Gunakan `FIRST_CODING_TASK.md`. Ticket CTIS-001 (SOP) adalah pekerjaan PO paralel, bukan prasyarat bootstrap.

**Semua modul FR01–FR10 harus selesai pada rilis internal V1**. Prioritas P0/P1/P2 mengatur dependency, bukan tanggal rilis fitur tertentu. G3/G4 memerlukan SOP, matriks izin, FIN approval, dan Grafana riil sebelum acceptance produksi.

## Definition of Ready — sebelum diberikan ke AI coding
- [ ] Deskripsi user story, input/output, mockup, API/schema, akses role, error cases, acceptance jelas.
- [ ] Tidak memakai keputusan SOP-001/SEC-001/FIN-001 yang belum selesai sebagai fakta; tiket scaffold/data dummy boleh tetap READY NOW.
- [ ] Data uji sintetis; tidak menyertakan secret/NDAs/IP internal asli.
- [ ] Scope file dan dependensi branch disebutkan; test yang harus ditambah disebutkan.

## Definition of Done — baru boleh `checked`
- [ ] Ada perubahan kode yang bisa dijalankan, test baru/lulus, tidak ada TypeScript/lint error.
- [ ] Review manusia/integrator, pengujian negatif izin bila domain sensitif.
- [ ] Tidak ada migrasi skema atau kontrak breaking tanpa persetujuan.
- [ ] UI mencakup loading/empty/error states dan responsive bila terkait frontend.
- [ ] Dokumentasi & changelog diperbarui, video/screenshot/test output secukupnya untuk review.
