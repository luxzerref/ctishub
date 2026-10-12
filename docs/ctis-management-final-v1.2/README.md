# CTIS Management System — PRD Final Baseline V1.2

**Keputusan:** `1C / 2A / 3C` (9 Oktober 2026).

- **1C:** SOP progress adalah sumber resmi; detail SOP **belum diterima**, maka workflow versioned/configurable dan real mapping masih terblokir.
- **2A:** deployment VM/server internal dan jaringan privat.
- **3C:** SELURUH modul masuk satu target rilis V1; tahap/gate dalam dokumen adalah dependensi pengerjaan, **bukan penundaan modul ke V2**.
- **Koreksi UX terbaru:** Stakeholder satu menu direct-link ke tabel `/stakeholders`, detail stakeholder memuat tab `Aset IP & Whitelist` **gabungan**; tidak ada submenu Stakeholder.
- **Ekstensibilitas & integrasi:** registry modul/menu/API; `Administrasi > Integrasi & Otomasi` untuk OpenCTI, MISP, Telegram, Discord, Grafana, dan provider lain; koneksi live menunggu izin INT-001.

## Urutan baca

1. `PRD_FINAL.md` / `PRD.md` — spesifikasi target V1 semua modul dan acceptance.
2. `FIRST_CODING_TASK.md` — tiket coding pertama **CTIS-DEV-001** + prompt AI siap salin.
3. `DECISIONS.md` — keputusan terkunci dan poin bisnis yang masih menunggu.
4. `SOP_REQUEST.md` — data SOP minimal yang harus diberikan tanpa membocorkan informasi sensitif.
5. `INFORMATION_ARCHITECTURE.md`, `UI_DESIGN_SYSTEM.md` — menu + UI Cosmic Pixel.
5a. **`STAKEHOLDER_TABLE_SPEC.md`** — tabel satu halaman, detail stakeholder, tab IP & whitelist gabungan.
5b. **`EXTENSIBILITY_GUIDE.md`** + `examples/` — panduan menambah menu, fitur, route/API, migrasi, dan connector.
5c. **`INTEGRATION_HUB.md`** — OpenCTI, MISP, Telegram, Discord, Grafana, dan standar sinkronisasi/notifikasi.
5d. **`INTEGRATION_APPROVAL_TEMPLATE.md`** — template persetujuan pemakaian konektor dan klasifikasi data; **`CHANGELOG.md`** — histori revisi.
6. `DATA_DICTIONARY.md`, `ARCHITECTURE.md`, `API_CONTRACT.yaml`, `API_CATALOG_V1.md` — database, deployment, API.
7. `WORKSTREAM_PLAN.md`, `BACKLOG.md`, `TASKS.csv`, `AI_WORKFLOW.md` — pekerjaan paralel beberapa AI.

## Mulai kerja hari ini

- **AI Coding:** jalankan `CTIS-DEV-001` dari `FIRST_CODING_TASK.md`. **Tidak memerlukan SOP dahulu.**
- **Product owner:** isi `SOP_REQUEST.md` dan klarifikasi SEC-001/FIN-001.
- **Integrasi:** seluruh schema/kontrak/keamanan harus punya satu penanggung jawab merge; data asli tidak dipaste ke AI yang tidak disetujui.
- **AI integrasi:** setelah scaffold tersedia, buat registry, tests dengan adapter stub, dan data dummy, **tanpa** token/provider live sampai INT-001.

## Batasan penting

- Aplikasi internal, **bukan** SaaS publik/multi tenant; tidak otomatis mengeksekusi firewall, transfer bank, atau menggantikan arsip/sistem finansial resmi.
- Grafana V1: link privat berizin **dan ringkasan health read-only**; embed iframe opsional setelah security review.
- V1 lengkap belum dapat diklaim disetujui untuk produksi sampai SOP progress, role/approval, data asli, keamanan, backup, UAT dan Grafana diuji di infrastruktur resmi.
- Dashboard screenshot lama digunakan sebagai acuan UX, bukan data yang di-hardcode. Semua aset pixel harus orisinal atau memiliki izin.
