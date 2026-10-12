# AI Collaboration Playbook V1.2 — Semua Modul CTIS, Banyak AI

**Keputusan tetap: 1C = SOP configurable & belum tersedia; 2A = private VM; 3C = seluruh modul target satu rilis V1.** Semua AI harus membaca `DECISIONS.md` dan tidak hardcode status screenshot.

## 1. Prinsip kerja

**Jangan menugaskan 5 AI untuk 'buat aplikasi CTIS' secara bersamaan.** Gunakan satu **Integrator / Tech Lead** (manusia dibantu AI) yang menjaga PRD, database, kontrak API, izin, dan merge. AI spesialis diberi tiket sempit dengan kriteria terukur.

### Pembagian peran agent
| Agent | Output | Area ownership | Larangan utama |
|---|---|---|---|
| `PM-BA` | PRD, user story, acceptance, UAT, keputusan bisnis | `/docs`, backlog | Tidak menyimpulkan SOP/approval tanpa konfirmasi |
| `ARCH-DB` | workflow versioned, arsitektur, Prisma schema, migration, API contract, ADR | `/prisma`, `/src/lib`, kontrak | Tidak mengubah schema tanpa migration review |
| `FRONTEND` | UI cosmic, komponen, halaman, accessibility, test UI | `/src/components`, `/src/app/(app)` | Tidak mengubah DB/schema atau invent permission |
| `BACKEND` | services/API, query, transactions, authorization tests | `/src/modules`, `/src/app/api` | Tidak mengubah kontrak tanpa persetujuan |
| `INTEGRATION` | adapter OpenCTI/MISP/Telegram/Discord, worker/outbox, mapping, mock failure tests | `/src/modules/integrations` | Tidak menaruh token di prompt/frontend, live disabled tanpa INT-001 |
| `SECURITY` | threat model, matrix akses, negative tests | tests/security + laporan | Tidak menambah public access/bypass agar demo jalan |
| `QA-TEST` | unit/integration/E2E, defect & regresi | `/tests` | Tidak menganggap visual mock sebagai fungsi selesai |
| `OPS` | Docker, CI, migration, backup/restore, observability | deployment/CI | Tidak memakai data produksi pada staging/AI |
| `INTEGRATOR` | review/merge, release, konsistensi dokumentasi | cross-repo | Tidak approve own unreviewed sensitive changes |

**Catatan:** yang tertera adalah *peran pekerjaan*, bukan kewajiban memakai AI vendor/model berbeda untuk tiap baris. Satu AI dapat mengisi beberapa peran secara berurutan; perubahan bersamaan tidak boleh berbagi ownership file.

## 2. Gunakan AI berdasarkan tingkat kompleksitas
- **AI lokal kecil/menengah (mis. 9B):** pembuatan komponen UI dari spesifikasi jelas, unit test sederhana, refactor terbatas, pembersihan teks, generation seed dummy, penjelasan error yang sudah menyertakan stack trace redacted.
- **Model lebih kuat / reasoning coding:** migrasi & relasi DB, RBAC/IDOR, workflow approval, konflik transaksi, desain API, security review, debugging lintas modul.
- **Manusia/penanggung jawab:** pemaknaan status, SOP organisasi, hak akses real, klasifikasi, NDA, keuangan, keputusan deploy dan otorisasi produksi.
- Jika memakai ChatGPT melalui **web subscription**, jangan berasumsi langganan web otomatis memberikan kuota API. Handoff dapat dilakukan manual (salin dokumen/tiket/potongan kode yang telah disanitasi) atau memakai tool yang memang terotorisasi.
- Hermes/agent orchestrator, bila dipakai, bertugas **mengantri dan memantau tiket**, bukan memberi akses root/database produksi kepada model.

## 3. Alur kerja per issue

```mermaid
flowchart LR
  PO[PO memilih issue + AC] --> IN[Integrator buat context packet]
  IN --> CODER[AI coder mengerjakan branch]
  CODER --> TEST[Lint typecheck unit integration]
  TEST --> REV[Reviewer AI terpisah + manusia]
  REV -->|revisi| CODER
  REV -->|approved| MERGE[Integrator merge]
  MERGE --> QA[Staging E2E/UAT]
  QA -->|lulus| DONE[Checklist issue]
```

1. Pilih **satu** tiket `CTIS-xxx` atau `CTIS-DEV-001`, jangan satu epic seluruhnya.
2. Integrator menyusun *context packet*: `PRD`, keputusan D-* relevan, data dictionary, API contract, UI guideline, **STAKEHOLDER_TABLE_SPEC**, **EXTENSIBILITY_GUIDE** atau **INTEGRATION_HUB** jika relevan, file yang boleh diedit, acceptance dan test command.
3. Kunci ownership folder/branch; agen tidak mengedit file yang sama dalam parallel.
4. Frontend boleh menggunakan mock API **dengan kontrak yang sama**, sehingga bisa bekerja paralel dengan backend setelah schema disetujui.
5. Agen mengirim diff, daftar file, alasan desain, daftar tes yang dijalankan, screenshot UI jika relevan, risiko/pertanyaan tersisa.
6. Reviewer memeriksa correctness, auth, regresi, access policy, dan hasil tes.
7. Integrator merge; update CHANGELOG/backlog; status `done` hanya setelah test + review.

## 4. Format paket kerja minimal untuk AI

```text
ISSUE: CTIS-044
ROLE: FRONTEND
GOAL: Implement menu Stakeholder DIRECT LINK → tabel dengan filter sektor/progress, pagination, klik nama → profil. DILARANG membuat submenu Stakeholder.
REFERENCE: PRD FR-01; STAKEHOLDER_TABLE_SPEC.md; INFORMATION_ARCHITECTURE section 2; UI_DESIGN_SYSTEM section 5.
API CONTRACT: GET /api/v1/stakeholders di API_CONTRACT.yaml.
ALLOWED FILES: src/app/(app)/stakeholders/**, src/components/stakeholders/**,
               src/components/ui/** (hanya tambah, tidak breaking).
FORBIDDEN: prisma/**, src/modules/auth/**, .env, pipeline deploy.
DATA: Dummy synthetic. Jangan minta screenshot NDA/IP/credential asli.
ACCEPTANCE: filter, sort, page; status loading/empty/error; responsive; no invented fields.
TESTS: typecheck, lint, unit component, Playwright list/filter flow.
OUTPUT: patch/PR + test results + known limitations. JANGAN klaim selesai tanpa test.
```

## 5. Prompt siap pakai: Integrator (arsitek)

> Kamu bertindak sebagai Tech Lead/Integrator untuk CTIS Management System. Baca PRD.md, ARCHITECTURE.md, DATA_DICTIONARY.md, API_CONTRACT.yaml, DECISIONS.md dan BACKLOG.md. Jangan menambah scope atau mengubah istilah bisnis tanpa ADR. Pilih satu tiket yang dependensinya selesai, tulis acceptance, affected files, API/schema contract, security constraints dan tests, lalu siapkan context packet untuk AI coder. Semua contoh data harus sintetis. Bila ada keputusan belum disahkan, tandai BLOCKED, jangan mengarang.

## 6. Prompt siap pakai: Frontend AI

> Kamu bertindak sebagai Senior Frontend Engineer. Kerjakan hanya tiket yang diberikan menggunakan Next.js + React + TypeScript. Patuhi UI_DESIGN_SYSTEM.md: dark soft pastel cosmic, pixel grid halus di luar panel, font mudah dibaca, reusable components dan responsif. Gunakan API_CONTRACT.yaml atau mock yang cocok 1:1. Jangan ubah DB, permission maupun business rule. Wajib buat loading/error/empty states, validasi form, aksesibilitas keyboard dan minimal unit/UI tests. Kirim diff, screenshot, hasil build/typecheck/lint dan keterbatasan.

## 7. Prompt siap pakai: Backend AI

> Kamu bertindak sebagai Senior Backend Engineer. Kerjakan hanya tiket yang diberikan; Next.js Route Handlers + Prisma/PostgreSQL, schema & OpenAPI mengikuti dokumen yang telah disetujui. Semua endpoint memerlukan auth, authorization per-role dan resource scope, input validation, pagination, transaksi dan audit ketika relevan. Jangan memasukkan secret, NDA, IP, atau data pegawai asli ke kode/seed/log. Buat test happy-path dan negative authorization. Jangan ubah API_CONTRACT.yaml/migrations global tanpa approval arsitek. Laporkan file, test dan risiko.

## 8. Prompt siap pakai: Security reviewer

> Bertindak sebagai security reviewer CTIS. Review diff untuk access control/IDOR, mass assignment, XSS/CSRF, SQLi, upload/download file, token leaks, log sensitive data, approval bypass, Grafana integration dan konfigurasi deployment. Bandingkan dengan role matrix dan OWASP ASVS. Keluarkan temuan dengan severity, lokasi file, langkah reproduksi memakai data dummy, mitigasi, serta test yang harus ditambahkan. Jangan mengubah production credentials atau mengusulkan security bypass untuk demo.

## 9. Prompt siap pakai: QA reviewer

> Bertindak sebagai QA Automation Engineer. Buat test plan untuk tiket CTIS-xxx berdasar acceptance criteria. Cakup positive, negative permission, edge cases, empty/error/loading, timezone Asia/Jakarta, data consistency, responsive dan regresi. Jalankan tes bila tools tersedia; bila tidak, tandai NOT RUN (jangan mengklaim pass). Sertakan langkah reproduksi, evidence, dan prioritas defect.

## 10. Aturan branching dan perubahan file (hindari tabrakan)
- Branch: `feature/CTIS-044-stakeholder-table`, `fix/CTIS-042-stage-history`.
- Pull request maksimal satu area bisnis bila memungkinkan; lint/typecheck/CI wajib green.
- **File yang hanya boleh diubah melalui integrator:** `prisma/schema.prisma`, `prisma/migrations/**`, `API_CONTRACT.yaml`, `src/modules/auth/**`, role matrix, design tokens global.
- Jika ada dua AI backend/FE butuh mengubah kontrak yang sama, buat keputusan kontrak dulu lalu update spesifikasi di satu PR.
- Gunakan `CODEOWNERS`, protected main, required reviews dan issue acceptance.
- Jangan mengirim seluruh repo besar ke setiap AI; kirim konteks minimum yang relevan plus peraturan bersama.

## 11. Cara menghemat token dan kerja ulang
1. Dokumen ringkas dan stabil sebagai *single source of truth*, bukan ulang narasi bebas pada setiap chat.
2. Bagi berdasarkan vertical slice yang punya definisi done; bukan 10 agen untuk satu file CSS.
3. Gunakan hasil test/error konkret dan spesifik, bukan prompt 'tolong perbaiki semua'.
4. Pastikan output AI berbentuk patch/commit/diff; integrator yang menggabungkan.
5. Model 9B dapat diberi pekerjaan lokal, tetapi jangan dijadikan reviewer tunggal bagi autentikasi, RBAC, migrasi, kas, atau file sensitif.
6. Setiap kegagalan/keputusan penting dicatat ke `docs/ADRs/` agar tidak diulang pada sesi AI lain.

## 12. Release checklist AI-assisted
- [ ] Tidak ada file `.env` asli, token Grafana, NDA, IP internal atau identitas asli di seed, prompt, issue, log, screenshot review.
- [ ] Tidak ada akses admin database/production yang diberikan pada coding agent.
- [ ] Role permissions dites pada API, bukan hanya tampilan tombol.
- [ ] Integritas status/history, count dashboard, approval dan uang diuji dengan skenario negatif.
- [ ] Semua hasil AI direview sebelum merge; rollback tersedia.


## 13. Langkah pertama dan paralelisasi yang aman (3C)

**Mulai dari `FIRST_CODING_TASK.md`: CTIS-DEV-001**, bukan tiket definisi SOP yang belum ada. Setelah scaffold lulus: (A) UI design system + shell serta registry direct-link stakeholder, (B) workflow versioned/schema planning, (C) model role & negative-test, (D) private deployment, (E) Integration Hub mock adapters untuk OpenCTI/MISP/Telegram/Discord dan Grafana. Setelah kontrak domain disetujui, NDA/persuratan; IP/feeds/CSIRT; kegiatan; keuangan/dinas; aset/Grafana dapat dikerjakan pada branch yang berbeda **dalam V1 yang sama**.

Sebelum merge: hanya satu integrator mengedit migration Prisma, OpenAPI canonical, global design tokens dan permission. Produk tidak ditandai `DONE` bila modul masih mock data dan belum ada UAT.

**Prompt pertama:** lihat `FIRST_CODING_TASK.md`. Semua prompt harus melarang penggunaan NDA/IP/stakeholder/credential asli dan harus memuat hasil tes yang benar-benar dieksekusi.

## 14. Prompt AI Integration (tiket EPIC 13)

> Bertindak sebagai Integration Engineer CTIS Hub. Baca INTEGRATION_HUB.md, EXTENSIBILITY_GUIDE.md, API_CONTRACT.yaml, DECISIONS.md. Kerjakan satu tiket CTIS-130 sampai CTIS-142 pada branch terpisah. Implementasi server-side worker/adapters dengan mock provider terlebih dahulu; OpenCTI GraphQL/MISP REST hanya metadata read-only, Telegram/Discord outbound notifikasi minimal. Token harus ada di secrets reference (tidak pernah di browser/test fixture/prompt). Tambahkan dedupe, retry/backoff, health+sync logs sanitized, permission checks, dan uji 401/403/429/timeout. Jangan mengaktifkan live integration sebelum INT-001 disahkan. Laporkan hasil test dan file/kontrak yang berubah.
