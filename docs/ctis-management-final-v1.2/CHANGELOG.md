# CTIS Management PRD Changelog

## V1.2.0 — 9 Oktober 2026

**Masukan product owner yang dikunci:**

- Sidebar **Stakeholder** berubah dari kelompok submenu menjadi **direct link ke tabel** `/stakeholders`.
- Klik nama/baris stakeholder membuka halaman profil `/stakeholders/[id]` dengan seluruh informasi sebagai tab.
- `Aset IP Stakeholder` dan `Whitelist IP` digabung menjadi **satu tab/tabel di profil**. Database tetap melacak IP dan riwayat keputusan whitelist sebagai relasi terpisah untuk audit.
- Tambah `Administrasi > Integrasi & Otomasi`: provider OpenCTI, MISP, Telegram, Discord, Grafana + jalur menambah provider baru.
- Tambah dokumentasi extensibility untuk menambah menu, fitur, API, DB migration, RBAC, event, connector, CI dan multi-AI.
- Tambah Epic 13, tiket CTIS-130 hingga CTIS-142; target V1 lengkap tetap dipertahankan.
- Tambah kontrak API awal untuk integrasi (status, health, sync, log), external CTI links, dan satu tabel IP/whitelist.

**Masih belum disahkan:** SOP progress khusus, hak akses/klasifikasi, keuangan/dinas, izin penggunaan kanal eksternal, OpenCTI/MISP live API keys, akses jaringan, dan setting production. Konektor provider contoh **bukan koneksi real**.

**Coding pertama tidak berubah:** `CTIS-DEV-001` bootstrap Next.js/TypeScript/PostgreSQL/CI/UI cosmic.

## V1.1.0 — 9 Oktober 2026

- Keputusan 1C/2A/3C: SOP stage dinamis, deploy private VM, seluruh modul dalam satu target V1.
- Dokumentasi arsitektur modular monolith, backlog, API, approval, Grafana private.
