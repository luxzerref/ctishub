# CTIS Hub — Decision register V1.2 (9 Oktober 2026)

**Sumber keputusan langsung dari product owner:** `1C, 2A, 3C`. Jangan membaliknya menjadi status 4 tahap, hosting publik, atau MVP yang hanya berisi stakeholder.

| ID | Keputusan / pertanyaan | Status | Pengaruh terhadap coding |
|---|---|---|---|
| KD-01 | Progress mengikuti **SOP khusus CTIS (1C)** | **DIKUNCI pendekatannya; rincian SOP belum diterima** | Workflow versioned dan configurable. DILARANG hardcode 4/5 stage atau mengisi data riil. |
| KD-02 | Deployment **server/VM internal (2A)** | **DIKUNCI** | Private-only network, PostgreSQL dan file privat, reverse proxy TLS, private Grafana. |
| KD-03 | **Seluruh modul target V1 (3C)** | **DIKUNCI** | Semua modul harus berfungsi sebelum V1 dinyatakan selesai. Workstreams boleh paralel. |
| KD-04 | Jenis aplikasi | **DIKETAHUI** | Aplikasi manajemen internal satu organisasi/tim, bukan multi-tenant publik. |
| KD-05 | Stack teknologi | **BASELINE TEKNIS, bisa diganti dengan ADR** | Next.js/TypeScript + PostgreSQL/Prisma + S3-compatible storage privat + OIDC; 1 repo modular monolith. |
| SOP-001 | SOP progress: daftar tahap, transisi, milestone, approval, output implementasi | **OPEN / WAJIB sebelum UAT bisnis progress** | Workflow engine bisa dibangun dummy, real mapping dan dashboard produksi BLOCKED. |
| SEC-001 | Matriks hak akses/klasifikasi/retensi | **OPEN / WAJIB sebelum akses data asli** | Scaffold dan halaman dummy boleh; permission bisnis final, import nyata, akses dokumen BLOCKED. |
| DATA-001 | Master sektor dan legacy Excel/CSV terotorisasi | **OPEN** | Boleh buat import preview dengan dummy; mapping resmi dan rekonsiliasi harus disahkan. |
| DOC-001 | Aturan nomor NDA/surat, pejabat, masa berlaku | **OPEN** | Buat register dan sequencing generik; nomor resmi dan approval BLOCKED. |
| CTI-001 | Makna feeds/laporan dan daftar IP/CIDR yang boleh disimpan | **OPEN** | V1 default metadata feed, no raw IOC, akses IP restricted. |
| FIN-001 | RAB, penerbit surat tugas, mekanisme pencairan, kas, SPJ, maker-checker | **OPEN / WAJIB sebelum transaksi nyata** | Bangun model/CRUD + test sintetis; transaksi uang riil BLOCKED. |
| OPS-001 | IdP internal, konektivitas Grafana/API read-only, kapasitas VM | **OPEN** | Bootstrap local boleh; SSO/health riil dan produksi menunggu konfigurasi internal. |
| UX-001 | Tema Cosmic Pixel + dashboard visual referensi | **DIKUNCI sebagai baseline desain** | Retain pixel grid, soft pastel, tabel profesional. Aset orisinal/berlisensi. |
| KD-06 | Sidebar Stakeholder **direct ke tabel**, bukan submenu | **DIKUNCI PO 9 Oktober 2026** | `/stakeholders` tabel, klik baris → `/stakeholders/{id}` tabs. Detail `Aset IP & Whitelist` satu tabel. |
| KD-07 | Ekstensibilitas dan konektor eksternal | **DIKUNCI sebagai target V1** | Menu `Administrasi > Integrasi & Otomasi`; OpenCTI/MISP read-only metadata, Telegram/Discord outbound berizin, Grafana read-only. Provider adapter + event worker. |
| INT-001 | Data yang boleh keluar ke OpenCTI/MISP/Telegram/Discord, approval & jaringan | **OPEN/Wajib sebelum koneksi live** | Adapter mock boleh dibangun; live provider harus disabled sampai izin, credentials service account, UAT. |
| INT-002 | Sumber data CTI & relasi mapping stakeholder ke identitas OpenCTI/MISP | **OPEN** | Jangan samakan entitas berdasar nama atau impor raw IOC otomatis. |

## Aturan keputusan

- `FINAL BASELINE` di PRD = **scope produk disepakati**, bukan detail SOP dan otorisasi sudah disahkan.
- Open items ditangani melalui *configuration* dan dummy only; jangan mengisi keputusan dari asumsi model.
- Skema data/workflow/API yang sudah berjalan memerlukan versioned migration dan ADR untuk perubahan breaking.
- Keputusan SOP-001 hanya boleh ditutup bila pemilik proses memberikan tahapan/transisi/approval nyata dan mengesahkannya.

## Next action

1. **Developer/AI coder sekarang:** kerjakan `CTIS-DEV-001` pada `FIRST_CODING_TASK.md`. Registry contoh `examples/` dipakai setelah fondasi selesai.
2. **Product owner paralel:** isi `SOP_REQUEST.md`, matriks SEC-001, dan flow persetujuan FIN-001.
3. **Integrator:** susun schema engine workflow menggunakan data sintetis dan ratifikasi API sebelum dua AI mengerjakan bidang beririsan.
4. **Pemilik integrasi:** tetapkan INT-001/INT-002 dan provider/service-account/network access; jangan kirim token ke AI.
