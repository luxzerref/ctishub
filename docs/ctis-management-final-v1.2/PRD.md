# PRD FINAL BASELINE — CTIS Management System (CTIS Hub)

**Versi:** 1.2.0 · **Tanggal baseline:** 9 Oktober 2026 · **Bahasa:** Indonesia · **Zona waktu:** Asia/Jakarta · **Mata uang:** IDR

**Status:** **BASELINE PRODUK DIKUNCI** untuk keputusan 1C/2A/3C. **BELUM TUNTAS pada SOP/otorisasi**. PRD ini adalah spesifikasi lengkap target V1, bukan klaim bahwa SOP, akses, maupun aplikasi telah disahkan/diimplementasikan.

**Pemilik produk:** Tim internal CTIS · **Deployment:** jaringan/VM internal · **Target rilis:** **V1 lengkap yang mencakup semua modul**, dengan workstream paralel dan satu integrasi terkontrol sebelum produksi.

## 0. Keputusan yang sudah dikunci (tidak boleh ditafsir ulang oleh AI)

| ID | Keputusan | Implementasi |
|---|---|---|
| KD-01 (1C) | Progress stakeholder mengikuti SOP CTIS khusus, belum disampaikan | Stage, label, urutan, validasi transisi, milestone, dan approval **berbasis workflow yang berversi dan dapat dikonfigurasi**, BUKAN enum tetap `MINAT/ANTRIAN/PROSES/IMPLEMENTASI`. Dilarang membuat status produksi sebelum SOP diverifikasi. |
| KD-02 (2A) | VM/server internal | UI, API, PostgreSQL, private document storage, reverse proxy HTTPS, backup, dan adapter Grafana hanya dapat diakses via jaringan privat/VPN/SSO yang sah. |
| KD-03 (3C) | Semua modul sekaligus | **Semua modul pada pasal 4 wajib berfungsi di V1**. Kode dibangun per dependensi/workstream paralel; tidak ada modul keuangan, NDA, IP atau Grafana yang ditunda keluar V1. |

**Blokir bisnis yang belum selesai:** SOP progress (SOP-001), matriks hak akses/klasifikasi (SEC-001), mekanisme dan pejabat persetujuan keuangan/dinas (FIN-001), serta akses IdP/Grafana organisasi (OPS-001) dan izin berbagi data/kanal integrasi eksternal (INT-001). Pekerjaan fondasi aplikasi tetap boleh dilakukan dengan data sintetis.

## 1. Ringkasan produk dan tujuan

CTIS Hub ialah **aplikasi manajemen internal**, bukan SaaS publik, bukan CTI collector/SIEM, dan bukan pengganti sistem persuratan atau keuangan resmi. Satu stakeholder menjadi objek referensi yang mengikat progres onboarding, NDA, feeds/laporan, IP/whitelist, CSIRT, kegiatan, dan dokumen.

**Tujuan:** sentralisasi register, pelacakan pekerjaan dan dokumen, transparansi capaian tim, pengendalian aset dan belanja internal, serta penyajian dashboard dinamis dan ringkasan monitoring Grafana. Spreadsheet lama dapat dimigrasikan setelah pemilik proses menyetujui pemetaan status/sektor dan klasifikasi data.

**Indikator keberhasilan yang diukur saat pilot, bukan angka rekaan:** akurasi rekap stakeholder/sektor/tahun, kelengkapan data, waktu pembuatan laporan, kegiatan memiliki PIC/tanggal, NDA terdokumentasi, seluruh transaksi finansial dapat ditelusuri, availability & waktu respons, serta tidak ada akses lintas izin pada pengujian negatif.

## 2. Aktor dan batas akses

- **System Administrator:** akun, role, konfigurasi, kesehatan sistem; **tidak otomatis** memiliki hak melihat isi NDA, alamat IP sensitif, atau nominal/kas.
- **Koordinator CTIS:** supervisi stakeholder, agenda, laporan, dan persetujuan yang memang diberikan secara formal.
- **PIC Stakeholder:** mengelola data/aktivitas stakeholder yang ditugaskan, tanpa akses lintas scope.
- **Operator/Pelaksana:** menjalankan tugas, laporan, dan registrasi teknis sesuai perizinan.
- **Petugas Keuangan:** RAB, bukti, pencairan dan kas sesuai mandat; tidak otomatis boleh menyetujui transaksinya sendiri.
- **Pimpinan/Viewer/Auditor:** dashboard/agregat dan rekaman yang diizinkan; audit dibatasi kewenangan.

Role di atas adalah **baseline untuk perancangan**. Matriks final `resource + action + scope + klasifikasi + approval` harus disahkan sebelum impor data riil dan peluncuran produksi. Semua permission berlaku di server/API, bukan hanya menu.

## 3. Information architecture — 8 menu utama sidebar (1 direct link)

| Kelompok | Submenu final V1 |
|---|---|
| **Dashboard** | Ringkasan CTIS; Statistik Stakeholder; Progress CTIS; Agenda & Alert |
| **Stakeholder** | **Tautan langsung ke satu tabel** `/stakeholders` (TANPA submenu). Klik nama/baris membuka `/stakeholders/{id}`; detail memiliki tab Profil, Progress, NDA/Persuratan, Aset IP & Whitelist, Feeds, CSIRT, Kegiatan dan Riwayat. |
| **Kegiatan & Tim** | Rencana Kegiatan; Kalender; Penugasan; Realisasi/Notula |
| **Dokumen & NDA** | Register NDA; Persuratan Masuk/Keluar; Arsip Dokumen; Pengingat Jatuh Tempo |
| **Keuangan & Dinas** | RAB; Pengajuan & Persetujuan; Realisasi/Pencairan/Kas; Perjalanan Dinas & SPJ |
| **Aset & Infrastruktur** | Inventaris Aset CTIS; Server & Layanan; Monitoring Grafana; Pemeliharaan |
| **Pelaporan** | Rekap Stakeholder; Rekap Kegiatan; Keuangan; Ekspor Berizin |
| **Administrasi** | Pengguna & Role; Master Data & Workflow SOP; Template; **Integrasi & Otomasi (OpenCTI, MISP, Telegram, Discord, Grafana, dll)**; Riwayat Integrasi; Audit Log; Konfigurasi |

Tab halaman detail stakeholder (satu sumber data): **Profil | Progress | NDA & Persuratan | Aset IP & Whitelist | Feeds | CSIRT | Kegiatan | Riwayat**. Nomor tabel adalah angka urut visual; identitas permanen memakai `stakeholder_code` dan UUID.

## 4. Kebutuhan fungsional V1 dan penerimaan minimum

### FR-01 — Stakeholder & pengelolaan sektor

**Navigasi:** sidebar `Stakeholder` langsung membuka tabel `/stakeholders` tanpa submenu; klik stakeholder menuju `/stakeholders/{id}`. Detail memakai tab dan data relasional terhubung.

**Kolom tabel:** Nomor, Stakeholder, Progress, Sektor, Tahun Pengajuan, Tahun Implementasi, Jangka Waktu NDA, Laporan (Feeds), Keterangan Progress, Nomor NDA, Checklist Whitelist, CSIRT, PIC, dan aksi. Pengguna bisa memilih kolom agar tabel tidak melebar berlebihan. Spesifikasi lengkap: `STAKEHOLDER_TABLE_SPEC.md`.

**Fungsi:** CRUD/arsip, pencarian/pagination/filter server-side, pengelompokan sektor, PIC, tab detail, validasi duplikasi, impor CSV/XLSX melalui *dry-run → preview → konfirmasi → commit*, ekspor berizin, audit perubahan. Semua relasi (NDA/IP/feeds/kegiatan) ditautkan dengan UUID stakeholder.

**AC:** membuat satu stakeholder menghasilkan tepat satu objek; pencarian dan filter hanya memperlihatkan data dalam scope; impor ulang idempoten; jumlah sektor menggunakan *satu sektor utama per stakeholder*, dan entitas terarsip tidak ikut KPI aktif.

### FR-02 — Progress CTIS sesuai SOP **[MENUNGGU SOP-001 UNTUK ATURAN RESMI]**

**Dilarang hardcode status dari screenshot.** Basis data memuat `workflow_definitions`, `workflow_versions`, `workflow_stages`, `workflow_transitions`, `workflow_milestone_templates`, `stakeholder_workflow_instances`, `stakeholder_stage_events`, `stakeholder_milestones`.

**Fungsi:** satu versi workflow terpublikasi untuk setiap skema layanan, urutan stage, label, transisi sah, syarat bukti, PIC/peran yang berhak, milestone, opsi persetujuan, tanggal berlaku, perubahan dengan jejak audit, dan migrasi versi terkontrol. Stage yang dihapus dari pilihan aktif **tidak boleh menghapus sejarah**. Perubahan stage lewat command transaksional dengan kontrol versi untuk mencegah lost update.

**AC:** data demo dapat menggunakan workflow sintetik yang jelas berlabel DEMO; stage disajikan dinamis dari API; transisi ilegal mendapat 409/422; histori tidak dapat tertimpa; dashboard merekap stage berdasarkan workflow aktif/versi yang dijelaskan. **Tidak boleh UAT operasional atau impor progress riil sampai SOP disahkan.**

### FR-03 — NDA, persuratan dan arsip

**NDA:** nomor, pihak terkait, tanggal tanda tangan, efektif, berakhir, kategori/klasifikasi, PIC, file, status, versi/perpanjangan, reminder konfigurabel. **Persuratan:** masuk/keluar, nomor, tanggal, perihal, pengirim/penerima, keterkaitan stakeholder/kegiatan, status tindak lanjut dan lampiran. **Arsip:** klasifikasi, checksum, versi dokumen, pemegang arsip, riwayat akses/unduh.

**AC:** nomor NDA dan surat mengikuti namespace resmi, tidak memakai `MAX+1`; dokumen tidak dapat diunduh tanpa izin; perpanjangan membuat histori; notifikasi jatuh tempo tidak terkirim berulang karena cron duplikat.

### FR-04 — Feeds/laporan, IP, whitelist, dan CSIRT stakeholder

**Feeds:** catat tipe/periode/jumlah/status validasi/tanggal diterima/dokumen/referensi sistem CTI; default menyimpan *metadata*, bukan IOC/payload sensitif. **Aset IP & Whitelist:** satu tab dan **satu tabel UI** berisi IPv4/IPv6/CIDR, label/fungsi, verifikasi, status whitelist derived, masa berlaku, PIC, bukti. Secara backend `stakeholder_ip_assets` terpisah dari relasi request/review/execution whitelist untuk histori, approval, audit, dan revoke; jangan membuat dua menu. **CSIRT:** unit/registrasi/status kontak/verifikasi; jangan jadikan hanya satu checkbox.

**AC:** badge whitelist dihitung dari permohonan IP terkait, tidak disimpan sebagai boolean terpisah; whitelist **tidak** mengonfigurasi firewall otomatis di V1; IP dan kontak di-redact menurut role; semua approval tercatat.

### FR-05 — Rencana kegiatan, tugas dan kalender

**Kegiatan:** judul/kategori, stakeholder jamak, PIC/personel, tanggal mulai/akhir WIB, online/offline, lokasi, agenda, tujuan, status, anggaran terkait, evidensi, notula, tindak lanjut. **Kalender** bulan/minggu/daftar dan filter; **tugas** checklist, PIC, deadline, prioritas, status, komentar dan pengingat. Perjalanan dinas ditautkan ke kegiatan sebagai sub-alur keuangan.

**AC:** tambah/edit kegiatan langsung tercermin di kalender, agenda dashboard, daftar tugas, dan detail stakeholder; timezone konsisten; perubahan jadwal punya histori; jangan kirim isi sensitif pada push notifikasi.

### FR-06 — Dashboard CTIS sesuai tangkapan layar

**Filter global:** Progress (dinamis dari SOP), Sektor, Stakeholder, Tahun Pengajuan/Implementasi, Reset. **Komponen wajib:** jumlah stakeholder; kartu per stage dinamis (jumlah dapat lebih/kurang dari empat); batang horizontal jumlah stakeholder per sektor; capaian implementasi per tahun; tabel progress stakeholder terfilter; jadwal kegiatan tim; kartu NDA menjelang tenggat; tugas overdue; ringkasan status server. Tampilkan *last-updated*.

**Definisi metrik:** `COUNT(DISTINCT stakeholders.id)` dalam izin user; satu sektor utama per stakeholder; `tahun_implementasi` dari tanggal implementasi yang tervalidasi; stage berdasarkan instance/version SOP; kategori belum terpetakan diperlihatkan **Unmapped**, bukan dibuang diam-diam. Penghitungan chart/list/KPI harus memakai filter dan aturan scope yang identik. Angka `136` dari screenshot **bukan nilai tetap**.

**AC:** reset memulihkan seluruh filter; klik chart memfilter tabel; semua widgets mengindikasikan freshness; hasil agregat tidak bocor lintas scope; perubahan stakeholder yang disahkan terlihat setelah invalidasi cache.

### FR-07 — Inventaris aset CTIS dan Grafana internal

**Aset CTIS:** kode inventaris, jenis (fisik, server/VM, layanan, lisensi bila relevan), lokasi, pemilik, PIC, status, warranty, riwayat pemeliharaan. **Server/layanan:** keterkaitan aset, environment, owner, health source, status terakhir, runbook. **Grafana V1 wajib:** deep link dashboard *privat* untuk user berizin, plus ringkasan CPU/RAM/storage/availability/status melalui adaptor backend read-only yang disetujui atau integrasi sumber metrik Grafana/Prometheus resmi. Jika data sudah stale, tampil `STALE/UNKNOWN`, bukan `UP`.

**AC:** request client tidak pernah memperoleh Grafana token/secret; status memuat `checked_at/source`; down vs unknown dibedakan; koneksi hanya jalur internal; akses ke dashboard asli tetap memerlukan autentikasi. **Iframe embedding bukan syarat V1**; hanya setelah review cookie, CSP, SSO, clickjacking.

### FR-08 — RAB, pencairan, kas, dan perjalanan dinas **(WAJIB V1)**

**RAB:** program/kegiatan, item, qty, satuan, unit price presisi, total, sumber anggaran dan revisi/versi. **Persetujuan:** pengajuan → pemeriksaan → persetujuan/penolakan/revisi oleh pemilik kewenangan. **Realisasi:** klaim, biaya, bukti, status, nominal realisasi; **pencairan/kas:** permohonan, persetujuan, pencatatan transaksi/buku kas, rekonsiliasi dan koreksi tercatat. **Perjalanan dinas:** personil/kegiatan, surat tugas, waktu, RAB, realisasi, dokumen SPJ, status.

**AC:** saldo tidak berbasis `float`, ledger append-only dengan transaksi koreksi/reversal; tidak boleh menghapus transaksi finansial yang sudah diposting; maker-checker berlaku; pengguna tidak dapat approve klaim sendiri jika SOP melarang; bukti akses-terbatas; angka RAB dan realisasi dapat ditelusuri ke item dan jurnal. Aplikasi hanya **register/manajemen internal**, tidak melakukan transfer bank atau mengganti aplikasi pembayaran resmi.

### FR-09 — Pelaporan, ekspor, notifikasi

**Rekap:** progress per periode/sektor, daftar stakeholder, NDA, kegiatan, feeds, CSIRT/whitelist, aset CTIS, kesehatan infrastruktur, realisasi anggaran, perjalanan dinas. **Ekspor:** CSV/XLSX/PDF dengan permission per kolom/row, watermark/metadata jika perlu, jejak audit. **Notifikasi:** in-app untuk masa berlaku NDA, agenda, tugas, approval, aset maintenance dan anomali health yang sah.

**AC:** hasil ekspor tidak melampaui scope tampilan yang diizinkan; setiap unduhan/ekspor sensitif dicatat, job notifikasi idempoten dan redacted.

### FR-10 — Platform, identitas, admin, audit

**Syarat:** tidak ada registrasi publik; login via IdP OIDC organisasi + MFA apabila tersedia, atau Keycloak privat yang disetujui; pengaturan pengguna/role; kebijakan scope per stakeholder; master sektor, template, SOP workflow versioning, approval routes; **Integrasi & Otomasi** (provider registry, koneksi, logs, aturan notifikasi); audit perubahan dan ekspor; pengaturan backup/restore dan jadwal retention.

**AC:** route dan API default-deny; sesi expired ditolak; pengujian IDOR/CSRF/privilege escalation/approval bypass lulus; rahasia tersimpan di secret store/server only.

### FR-11 — Extensibility: modul, menu, API, dan fitur berkelanjutan

**Syarat:** struktur modular monolith, manifest modul di source control, registry navigasi (`link` / `group` / `hidden`), feature flags, reusable data table/detail tabs, dan standar OpenAPI `/api/v1`. **Stakeholder** wajib bertipe direct `link` ke tabel, bukan expandable submenu. Penambahan fitur mengharuskan pemilik domain, model data, route, kontrak API, permission, audit, migrasi, test, dokumentasi dan acceptance yang ditinjau; tidak boleh membuat runtime plugin yang mengeksekusi kode pihak ketiga tanpa review. Panduan implementasi: `EXTENSIBILITY_GUIDE.md`, `examples/feature-manifest.ts`.

**AC:** modul demo sintetis dapat ditambahkan di kelompok existing tanpa memodifikasi auth/DB domain lain secara sembarangan; menu menyesuaikan permission; URL/API tetap menolak unauthorized; perubahan kontrak/migrasi direview; tidak merusak detail stakeholder atau grafik lama.

### FR-12 — Integration Hub & konektivitas eksternal (cakupan V1)

**Lokasi menu:** `Administrasi > Integrasi & Otomasi` (`/admin/integrations`), bukan menu utama baru. **Penyedia V1:** OpenCTI GraphQL **read-only metadata/link**; MISP REST **read-only metadata/link**; Telegram Bot API **outbound notifikasi terotorisasi**; Discord incoming webhook **outbound notifikasi terotorisasi**; Grafana health read-only + deep-link privat. Provider baru dapat ditambah dengan adapter/registry. Koneksi langsung menggunakan host/credential sungguhan belum dibuat dan menunggu INT-001 dan OPS-001.

**Syarat:** adapter server-side per provider, credential `secret_ref` nonclient, mode/capabilities, health + data freshness, job worker/scheduler, transactional outbox, retry/backoff, idempotency, dead letter, filter klasifikasi/TLP, mapping entitas eksplisit, log sinkronisasi dan audit. Konektor harus dinonaktifkan secara default sampai izin dan uji keamanan disahkan. Default tidak menyalin raw IOC/NDAs/IP/keuangan keluar CTIS. Perintah chatbot inbound dan write-back CTI memerlukan keputusan/approval terpisah. Lihat `INTEGRATION_HUB.md`.

**AC:** semua kartu konektor dan mock path V1 mengikuti kontrak; integrasi aktif diuji dengan instansi uji sah dan service account sempit; observer tanpa izin tak bisa test/sync atau melihat secret; notifikasi tak membawa data restricted; duplikat event tak menghasilkan spam; saat provider down state DEGRADED/ERROR tanpa merusak transaksi CTIS; konektor bisa dimatikan cepat; live activation ditolak sebelum INT-001/SEC-001/OPS-001 diselesaikan.

## 5. Arsitektur teknis final baseline

- **Model:** *modular monolith* satu repo, satu database relasional; domain modular agar AI paralel dapat bekerja tanpa berbagi migrations.
- **Frontend/backend:** Next.js App Router + TypeScript + route handlers; Tailwind, UI components aksesibel, TanStack Table, Recharts, React Hook Form + Zod.
- **DB:** PostgreSQL privat + Prisma (versi tool dipin di lockfile); constraints, indeks, migrasi ditinjau arsitek.
- **File:** private S3-compatible storage lokal (mis. MinIO), enkripsi/backup dan scan upload; metadata di DB, signed download setelah server-side authorization.
- **Identity:** OIDC/SSO + MFA menurut IdP organisasi; RBAC + scope + klasifikasi di backend.
- **Deployment:** VM internal Linux, Docker Compose/pilot terkontrol, reverse proxy TLS internal, firewall ke subnet terotorisasi, backup/restore teruji, audit & health logs.
- **Grafana:** private server-side read-only adapter, SSO/tautan internal, `checked_at`, dan rate/caching; tidak ada token di client.
- **Scheduler/worker:** cron + worker terpisah untuk NDA/agenda/integration; transactional outbox, idempotency/dedupe, retry/backoff + dead letter; jangan menjalankan remote API di DB transaction.
- **Integrasi:** provider adapters server-side OpenCTI/MISP/Telegram/Discord/Grafana; config nonsecret+`secret_ref`, default disabled hingga INT-001; read-only external CTI, outbound notifikasi metadata minimal.
- **Standar:** `/api/v1`, JSON `snake_case` secara konsisten, OpenAPI spec/typed client dari kontrak, schema and permission central. API bisnis detail yang belum disetujui **tidak boleh ditafsir sebagai kontrak final**.

## 6. UX/UI final baseline

- **Tema:** dark soft pastel cosmic, pixel-grid halus pada shell, komponen bersih untuk tabel besar, kartu metric soft-violet/cyan, batas panel lembut.
- **Fokus data:** header, filter, grafik, tabel, kalender, modal, breadcrumb dan empty/error/loading; jangan penuhi area data dengan pixel illustration.
- **Navigasi khusus:** `Stakeholder` langsung ke tabel tanpa submenu; detail stakeholder menampung tab; `Integrasi & Otomasi` adalah submenu Administrasi.
- **Mobile:** sidebar drawer, tab scroll, mode tabel kartu/kolom prioritas, grafik responsif; warna status harus punya teks.
- **Aset:** orisinal/berlisensi untuk penggunaan organisasi, tidak menyalin identitas website rujukan.

## 7. Kualitas, keamanan, dan acceptance lintas modul

1. **Data:** semua input divalidasi server; duplikasi dan konflik ditangani; waktu internal UTC, ditampilkan WIB; angka IDR presisi.
2. **Akses:** HTTPS + jaringan privat; RBAC/resource scope berlaku pada list, detail, update, exports, upload/download dan dashboard aggregates.
3. **Dokumen:** allowlist file type/size, magic bytes, scanning, private object storage, logging unduhan dan retention sesuai kebijakan.
4. **Keuangan:** maker-checker, koreksi tercatat, idempotent posting dan transaksi DB untuk konsistensi saldo.
5. **Observability:** health route minimal, metrics/log aman, status Grafana stale-aware; tidak memunculkan secret/PII dalam error.
6. **Reliabilitas:** backup dan **uji restore**, runbook failover/rollback, migration review, staging internal.
7. **QA:** unit + integration + E2E; test negatif untuk IDOR, role bypass, file access, import, approval; pemeriksaan konsistensi dashboard dan keuangan.
8. **Rilis:** seluruh 8 kelompok menu memiliki fitur fungsional sesuai FR. Tidak dianggap selesai hanya karena halaman tersedia atau mockup terlihat mirip.
9. **Integrasi:** data sharing ke provider eksternal ditinjau SEC-001/INT-001, egress allowlist, TLS, secrets nonclient, retry/dedup/dry-run, disabled switch, API provider pinned/tested per instansi.

**Target angka kapasitas, RPO/RTO, dan SLA** baru difinalkan dari kapasitas VM/penggunaan tim; jangan mengarang angka.

## 8. Rencana pengerjaan untuk 3C: **satu target rilis lengkap**, banyak workstream

| Gate internal (bukan mengurangi scope V1) | Keluaran | Boleh paralel setelah gate |
|---|---|---|
| G0 — repo/platform | skeleton project, test pipeline, DB lokal, token UI, health | UI shell, desain workflows, inventaris API setiap modul |
| G1 — security + domain contracts | schema versioned, OIDC/RBAC, OpenAPI standar, fake seed | frontend/backend domain terpisah, role tests |
| G2 — stakeholder + dashboard | CRUD, SOP engine dummy, histori, tabel direct-link stakeholder dan detail tab, dashboard dinamis | NDA, feeds/IP, integrasi adapter sandbox, aset, keuangan paralel |
| G3 — seluruh domain terhubung | semua modul termasuk konektor OpenCTI/MISP/Telegram/Discord mock dan live sandbox yang disetujui memakai kontrak/DB sama | UAT lintas domain, integrasi, migration dry-run |
| G4 — hardening & UAT | SOP resmi diimpor, maker-checker disahkan, Grafana privat tervalidasi, full security test | controlled release internal V1 |

**Aturan release:** semua modul adalah bagian scope V1 (bukan `V1 nanti`); gate hanya checkpoint kerja dan perakitan, bukan pengurangan scope. **Jangan** kerjakan semua modul dengan satu prompt besar atau berikan banyak AI hak mengubah `prisma/schema.prisma` yang sama.

## 9. Data yang harus disiapkan product owner tanpa mengunggah rahasia

- SOP alur progress (nama tahap, definisi, syarat pindah, PIC, bukti, rollback, persetujuan, kapan implementasi dianggap tercapai).
- Matriks role vs aksi vs scope vs klasifikasi dan kebijakan retensi NDA, data kontak, IP dan transaksi.
- Master sektor yang sah, format spreadsheet legacy, aturan nomor NDA dan persuratan, kategori kegiatan, format laporan feeds.
- Alur pengajuan/pencairan/kas/dinas dan pejabat berwenang; tata cara SPJ menurut organisasi.
- Daftar tipe aset, katalog layanan, Grafana access plan (tanpa credential), estimasi ukuran data dan lokasi VM internal.
- Kebijakan INT-001: persetujuan penggunaan OpenCTI/MISP/Telegram/Discord, batas kategori data/TLP per channel, versi instansi dan rute egress (tanpa mengirim credential ke AI).

Gunakan **contoh anonim/sintetis** saat berdiskusi dengan AI; dokumen resmi berklasifikasi hanya disampaikan melalui kanal dan alat yang diotorisasi.

## 10. Go/no-go rilis V1

V1 boleh diproduksikan hanya bila: seluruh FR01–FR12 memenuhi acceptance; SOP resmi dan role/approval disahkan; dashboard konsisten; NDA dan IP terlindungi; RAB/kas lolos rekonsiliasi serta otorisasi; Grafana dapat ditinjau privat tanpa secret bocor; konektor OpenCTI/MISP/Telegram/Discord yang disetujui lulus UAT tanpa kebocoran data; backup+restore dan rollback diuji; security findings prioritas tinggi ditutup; UAT tim CTIS ditandatangani.

**Tidak memblokir coding pertama:** ketidaktersediaan SOP final, detail Grafana, dan data legacy. Coding pertama hanya fondasi aman tanpa keputusan proses.

## 11. Dokumen pengendali dan perubahan

- `DECISIONS.md`: ledger status keputusan. `SOP_REQUEST.md`: format pengumpulan SOP custom.
- `DATA_DICTIONARY.md`: tabel/constraint. `API_CONTRACT.yaml`: kontrak dasar + rencana endpoint.
- `BACKLOG.md` + `TASKS.csv`: daftar tugas target V1 dan dependensi.
- `FIRST_CODING_TASK.md`: tiket pertama yang aman dikirim ke AI coder.
- `STAKEHOLDER_TABLE_SPEC.md`: satu tabel stakeholder langsung dan satu tab Aset IP & Whitelist.
- `EXTENSIBILITY_GUIDE.md` + `examples/`: SOP menambah menu, fitur, API, dan connector.
- `INTEGRATION_HUB.md`: kontrak adapter, aturan data sharing, provider matrix, logging/worker.
- Perubahan status/workflow, aturan persetujuan, permission, dan definisi KPI memerlukan change request, tinjauan arsitektur, kontrak API, migrasi dan regresi.
