# CTIS Hub — Integration Hub / Konektivitas V1.2

**Status:** rancangan terkonsep; koneksi riil BELUM dikonfigurasi. Target aplikasi: internal CTIS pada VM/server privat, bukan SIEM atau pengganti OpenCTI/MISP. Disahkan sebagai **cakupan desain V1** untuk OpenCTI, MISP, Telegram, Discord, Grafana; aktivasi produksi masing-masing menunggu credential, persetujuan pemilik sistem/data, jaringan dan UAT. Provider tambahan dapat didaftarkan kemudian.

## 1. UX menu integrasi

`Administrasi (expand) -> Integrasi & Otomasi` (`/admin/integrations`). Subhalaman/tab: `Konektor`, `Aturan Notifikasi`, `Riwayat Sinkronisasi`, `Riwayat Pengiriman`, `Pemetaan Entitas`, `Webhook/API Keys` (hanya jika dibutuhkan/diizinkan). Tidak menambah menu utama kesembilan.

**Kartu konektor** menampilkan provider, status `DISABLED / CONFIG_REQUIRED / READY / DEGRADED / ERROR`, mode baca/tulis, status izin, cek koneksi, sinkronisasi terakhir, versi target, jumlah retry terakhir, dan tombol *Uji Koneksi* / *Lihat Log*. Tidak menampilkan token, alamat jaringan internal sensitif, atau response mentah tanpa sanitasi. Health `READY` hanya berarti autentikasi/konektivitas berjalan, **bukan** data valid atau sinkronisasi berhasil.

## 2. Diagram arsitektur

```mermaid
flowchart LR
  UI[CTIS Hub UI] --> API[Backend CTIS /api/v1]
  API --> DB[(PostgreSQL CTIS)]
  API --> AUD[Audit & Access Policy]
  API --> OUT[(Transactional Outbox)]
  OUT --> WORK[Integration Worker / Scheduler]
  WORK --> REG[Connector Registry]
  REG --> OCT[OpenCTI GraphQL]
  REG --> MIS[MISP REST API]
  REG --> TEL[Telegram Bot API]
  REG --> DIS[Discord Webhook]
  REG --> GRA[Grafana HTTP API]
  WORK --> RUN[(Sync runs / retry / dead letter)]
  WORK --> MAP[(Entity mappings / cursors)]
  API --> SEC[Private Secrets Reference]
  WORK --> SEC
```

**Boundary:** frontend TIDAK menghubungi OpenCTI/MISP/Discord/Telegram/Grafana langsung menggunakan credentials internal. Semua request keluar lewat backend/worker. Worker di jaringan terpisah sesuai kebijakan, dengan egress allowlist, DNS/TLS validation, outbound proxy jika diperlukan. Tidak membuka port publik pada VM CTIS hanya untuk integrasi bot. Webhook inbound hanya diaktifkan setelah tinjauan konektivitas dan verifikasi tanda tangan/secret.

## 3. Matriks penyedia: tujuan dan arah data

| Provider | Fungsi CTIS utama | Alur awal yang direkomendasikan | Authentication/backend | Larangan default |
|---|---|---|---|---|
| **OpenCTI** | Menautkan record laporan/feeds stakeholder ke report/case/observable yang sudah ada; melihat judul/status/ID/tautan berizin | **Read-only CTIS <= OpenCTI**; untuk write-back harus ada persetujuan terpisah | GraphQL `/graphql`, token scoped; schema cocokkan versi terpasang (mis. OpenCTI 6.9.7 jika itu yang masih dipakai) | Jangan mengimpor ulang semua IOC ke CTIS; jangan mem-push data stakeholder ke OpenCTI otomatis |
| **MISP** | Menautkan MISP event/attribute ke feeds; status keterbitan tanpa menyalin intel mentah | **Read-only CTIS <= MISP**, `events/restSearch` dan endpoint spesifik versi; write-back opt-in | REST + API key service account read-only, PyMISP opsional | Jangan menduplikasi ingestion MISP -> OpenCTI yang sudah berjalan |
| **Telegram** | Notifikasi kegiatan, NDA mendekati akhir, task/approval yang disetujui | **Outbound CTIS -> Telegram** via bot `sendMessage`; inbound optional lewat *long polling* pada worker privat | Bot token + allowlisted chat ID, egress HTTPS | Jangan mengirim dokumen NDA, full IP list, IOC raw, data keuangan, PII, atau klasifikasi sensitif |
| **Discord** | Notifikasi operasional internal jika organisasinya menyetujui | **Outbound CTIS -> Discord** via incoming webhook per channel; inbound commands bukan default | Webhook URL disimpan sebagai secret; mention sanitization | Jangan mengirim classified/restricted content ke channel pihak ketiga |
| **Grafana** | Status layanan dan monitoring server/CTIS | **Read-only CTIS <= Grafana**, health summary dan deep-link privat | Service account token read-only; OIDC/SSO untuk link | Jangan menyematkan token ke URL/client, atau aktifkan anonymous embed |
| **Provider berikutnya** | SIEM/Wazuh, Email/SMTP internal, kalender, object storage, tanda tangan elektronik, tiket/ITSM | Dibangun via kontrak adapter yang sama | Sesuai protokol & izin | Jangan menjanjikan integrasi produksi sebelum desain data dan kebijakan disahkan |

### Sumber rujukan primer

- OpenCTI GraphQL: https://docs.opencti.io/latest/reference/api/ ; integrasi & `/graphql`: https://docs.opencti.io/latest/deployment/integrations/ . Kesesuaian field harus dicek ke schema **versi instansi target**, bukan dicopy dari `latest` begitu saja.
- MISP 2.5 OpenAPI: https://www.misp-project.org/documentation/openapi.html ; PyMISP: https://pymisp.readthedocs.io/en/latest/README.html .
- Telegram Bot API: https://core.telegram.org/bots/api (metode `sendMessage`, `getUpdates`, `setWebhook`). `getUpdates` dan webhook tidak dipakai secara simultan.
- Discord webhook: https://docs.discord.com/developers/resources/webhook (Execute Webhook, `allowed_mentions`, error/rate limit).
- Grafana token: https://grafana.com/docs/grafana/latest/developer-resources/api-reference/http-api/authentication/ .

## 4. Use cases yang harus berjalan dalam target V1

**UC-INT-01 — OpenCTI external reference:** Dari tab Feeds stakeholder, pengguna berizin mencari/menautkan `opencti_report_id` atau entitas relevan. CTIS menyimpan external ID, title snapshot (jika diizinkan), link privat, waktu terakhir diperbarui, jenis relasi, provenance. Klik `Buka di OpenCTI` menavigasi URL privat melalui SSO/session user; user harus punya akses di OpenCTI. Sinkronisasi tidak menyisipkan IOC ke tabel stakeholder.

**UC-INT-02 — MISP event link:** Feeds stakeholder menerima referensi `misp_event_uuid`, `event_info` yang disanitasi, `published`, `timestamp`, `tlp/tag_summary` yang diizinkan. Tidak mengimpor atribut detail kecuali ada keputusan owner. Jika OpenCTI sudah menarik MISP, pilih *source-of-truth* serta mapping agar satu event tidak tampil dua kali tanpa provenance.

**UC-INT-03 — Notifikasi agenda:** Perubahan jadwal yang disahkan menghasilkan domain event `activity.scheduled.v1`; policy engine menentukan channel Telegram/Discord mana yang menerima notifikasi ringkas: kode/judul publik yang disetujui, tanggal, link ke CTIS privat. Penyampaian berulang dicegah dengan idempotency key.

**UC-INT-04 — Pengingat NDA:** Event `nda.expiring.v1` memuat `stakeholder_id`, `nda_id`, `due_at`; renderer memilih template aman misalnya `Ada 1 NDA yang perlu ditinjau. Buka CTIS Hub.` Nomor/perihal NDA hanya bila klasifikasi dan izin tujuan menyatakan boleh.

**UC-INT-05 — Kesehatan server:** Backend menyajikan ringkasan `HEALTHY / DEGRADED / DOWN / STALE / UNKNOWN`, sumber dan waktu diperiksa. Grafana lengkap dibuka lewat tautan privat.

**UC-INT-06 — Operasi integrasi:** Admin berizin melihat sync log, kode error yang disanitasi, mengulang job gagal, mematikan konektor, menguji autentikasi read-only. Semua aksi terlacak audit.

## 5. Aturan sumber data dan pemetaan identitas

- **CTIS menjadi source-of-truth** untuk stakeholder, progress, NDA, kegiatan, biaya, aset internal, whitelist dan hak akses CTIS.
- **OpenCTI menjadi source-of-truth** untuk entitas threat intelligence dalam platform OpenCTI; **MISP** untuk event/attribute miliknya; **Grafana** untuk dashboard/monitoring; CTIS menyimpan **referensi/metadata yang perlu**, bukan menyalin seluruh dataset.
- Jangan menyamakan nama stakeholder dengan `Identity` OpenCTI atau `Org` MISP otomatis. Buat tabel `integration_entity_mappings` dengan `provider`, `external_id`/`uuid`, `local_entity_type`, `local_entity_id`, `mapping_type`, `approved_by`, `verified_at`. Diperlukan persetujuan jika memetakan identitas organisasi dan sektor sensitif.
- Simpan `source`, `first_seen_at`, `last_synced_at`, `external_updated_at`, `sync_run_id`, `import_policy_version` agar audit dan de-dup dapat dilakukan. `external_id + provider` unik pada scope yang relevan.
- Keputusan TLP/klasifikasi adalah kebijakan organisasi. **Default deny external notification** untuk data yang belum diklasifikasikan; jangan menganggap TLP:GREEN membolehkan pengungkapan bebas.

## 6. Database pendukung dan hubungan inti

- `integration_connections`: `id`, `provider_key`, `label`, `enabled`, `capabilities`, `mode` (`read_only`/`notify`/`write`), `config_json` **nonsecret allowlisted**, `secret_ref`, `last_health_at`, `state`, `created_by`.
- `integration_sync_runs`: `id`, `connection_id`, `job_type`, `cursor_start/end`, `started_at`, `ended_at`, `state`, `records_fetched/upserted/skipped/failed`, `sanitized_error`, `correlation_id`.
- `integration_entity_mappings`: local entity FK + provider external UUID / type + provenance + `verified_at`.
- `stakeholder_cti_links`: `stakeholder_id`, `provider`, `external_type`, `external_id`, `external_url_ref`, `classification`, `linked_by`, `linked_at`, `is_active`.
- `notification_routes`: event code, recipient group/channel ID ref, provider, enabled, allowed classification, template ID, approval policy.
- `notification_deliveries`: `event_id`, `route_id`, `idempotency_key` unique, attempt_count, `state`, `last_attempt`, provider message ref (redacted).
- `outbox_events`: transactional, `event_id` UUID, `event_type.vN`, `schema_version`, minimal safe payload, `classification`, timestamp; hanya worker terotorisasi boleh konsumsi.
- `integration_dead_letters`: event/job ID, sanitized failure, reprocess state, retention. Tidak menyimpan secret atau payload berbahaya di sini.

Migration harus additive sebisa mungkin, reversible, mendapat review Database Owner. Jika `config_json` ingin menyimpan endpoint base URL, harus allowlist per provider agar tidak menjadi SSRF proxy untuk actor.

## 7. Worker / proses asinkron

1. Perubahan bisnis selesai dalam satu transaksi dengan insert `outbox_events` (transactional outbox).
2. Worker polling outbox/queue; lakukan policy check pada waktu pengiriman, format template aman, dan panggil provider adapter.
3. Gunakan timeout, rate limit, backoff exponential+jitter, batas retry, dan circuit-breaker sederhana. Hormati `Retry-After` jika provider mengembalikannya.
4. `event_id + channel_id + template_version` menjadi `idempotency_key`; tidak mengirim dua kali karena worker restart.
5. HTTP 401/403 menandakan credential/permission issue → stop/halt dan alert admin, jangan retry tanpa batas. HTTP 429/5xx sementara → retry dengan batas.
6. Job ingest/pull menyimpan cursor/checkpoint hanya setelah commit; log persentase, jumlah skip & error, data freshness.
7. Dead-letter tidak otomatis dikirim ke Telegram/Discord bila dapat mengandung konten terklasifikasi; kirim metadata tingkat rendah saja.

Untuk deployment kecil, worker/cron process pada VM privat + PostgreSQL cukup. Jangan menambahkan RabbitMQ/Redis sebelum kebutuhan load/pengurutan membenarkan kompleksitas tersebut.

## 8. Kontrak adapter provider

Masing-masing provider implement `ProviderAdapter` dengan `checkHealth()`, `getCapabilities()`, `pull(context?)` bila relevan, `send(context?)` bila relevan. Mode operasi harus dibatasi permission dan config. Nama fungsi + tipe contoh ada di `examples/connector-contract.ts`. Adapter OpenCTI/MISP tidak wajib punya `send`, Telegram/Discord tidak wajib punya `pull`. Gunakan type-safe discriminated union, bukan satu antarmuka yang memaksa fungsi `send` di semua provider.

**Manajemen secret:** API token/key disimpan di secret manager atau file mount dengan permission ketat; `secret_ref` hanya referensi, tidak menerima string secret lewat form tanpa alur rotasi aman. Tidak pernah dicetak pada API response, log, browser, file dokumentasi, atau prompt AI. Per konektor gunakan service account/read-only bila tersedia; rotasi + disable + tanggal pemeriksaan + pemilik integrasi.

## 9. Desain REST API CTIS untuk integrasi

Semua endpoint di belakang session + permission `integrations:read/manage/test/sync`:

| Endpoint | Fungsi | Catatan |
|---|---|---|
| `GET /api/v1/integrations` | Daftar konektor & status (sanitized) | Tanpa secret URL/token |
| `GET /api/v1/integrations/{provider}/health` | Konektivitas terakhir, bukan eksekusi real-time otomatis | Tidak membocorkan detail internal |
| `POST /api/v1/integrations/{provider}/test` | Test read-only manual dengan audit | Rate-limit, MFA/step-up bila diperlukan |
| `GET /api/v1/integrations/runs` | Daftar job sync dan error sanitized | Admin only |
| `POST /api/v1/integrations/{provider}/sync` | Enqueue sync terkontrol | Idempotent, allowlist |
| `GET /api/v1/stakeholders/{id}/external-links` | Relasi metadata OpenCTI/MISP pada stakeholder | Hanya lingkup user berizin |
| `GET /api/v1/stakeholders/{id}/ip-assets` | Asset IP & ringkasan whitelist satu tabel | IP masked/redacted per permission |
| `GET /api/v1/notifications/routes` | Rules dan tujuan notifikasi | Admin only |

`API_CONTRACT.yaml` diupdate untuk kontrak minimal read-only. Endpoint mutasi integrasi sensitif harus disahkan dalam `API_CATALOG_V1.md` dan policy sebelum implementasi riil.

## 10. Keamanan, compliance, dan notifikasi eksternal

**Default pada V1:** Konektor ada secara fungsional, tetapi setiap koneksi eksternal **DISABLED** sampai persetujuan data owner. Egress firewall allowlist, TLS CA verification, DNS pin/hostname validation sesuai operasional, dan jangan izinkan URL arbitrer dari user (SSRF). Proteksi request/response size, timeout, pagination, HTML/content escaping, dan anti-markdown mention spam.

Untuk Telegram/Discord, **metadata minimum saja**: contoh `Kegiatan CTIS baru dijadwalkan — buka aplikasi internal untuk detail`. Jangan mengirim NIK, nama kontak pribadi, IP internal stakeholder, daftar credential, IOC mentah, nomor NDA beserta dokumen, angka kas, atau isi notula tanpa dasar klasifikasi/izin. Karena layanan eksternal memproses pesan di infrastrukturnya sendiri, **approval keamanan organisasi diperlukan sebelum penggunaan**; tidak boleh menyamakan chat privat dengan kontrol kerahasiaan internal.

Jika Telegram bot perlu membaca perintah dan CTIS tetap privat: worker `getUpdates` (long polling) dapat berfungsi melalui koneksi keluar HTTPS tanpa inbound Internet. Untuk Discord, incoming webhook cukup untuk pesan **keluar dari CTIS ke channel Discord**; fitur menerima perintah dari Discord perlu bot Gateway/Interactions tambahan, persetujuan jaringan dan kontrol user ID mapping. Jangan expose webhook inbound publik hanya untuk memudahkan demo. <internal note: no actual credentials>

## 11. Acceptance & staged activation

1. Semua provider punya adapter stub/mock + UI states (menggunakan data sintetis) + contract tests.
2. OpenCTI: `checkHealth` + look-up metadata report dengan akun read-only berhasil pada test environment sesuai versi, termasuk uji 401/403/timeout.
3. MISP: `checkHealth` + fetch approved event metadata; duplikat yang sudah dipetakan tidak menggandakan feeds.
4. Telegram/Discord: notifikasi dummy **yang disetujui** sampai ke channel sandbox; uji retry, 429, template sanitization, dan dedup.
5. Grafana: summary read-only tanpa token client dan link SSO/VPN; status STALE/UNKNOWN benar pada outage.
6. Konfigurasi, job, schema, dan audit bebas dari secrets saat pengujian automated.
7. Permission negatif: viewer tidak bisa test/sync/menambah konektor atau melihat metadata di luar scope.
8. Emergency switch untuk menonaktifkan konektor per provider dan global `EXTERNAL_DELIVERY_ENABLED=false`.
9. Inbound Telegram (opsional) dan Discord commands (opsional) tidak dianggap selesai tanpa persetujuan dan tes keamanan tersendiri.

## 12. Ketergantungan yang harus dikonfirmasi owner

**INT-001:** organisasi mengizinkan channel Discord/Telegram untuk kelas notifikasi apa? **INT-002:** apakah OpenCTI dan MISP sudah memiliki integrasi dua arah dan apakah API read-only tersedia? **INT-003:** versi instansi, hostname internal, service-account ownership tanpa membagikan token. **INT-004:** mapping org/stakeholder dan classification/TLP yang boleh dibaca. **INT-005:** SLA sinkronisasi (real-time, 15 menit, harian), retention & pesan error ke admin. **INT-006:** outbound egress proxy/firewall/DNS dan status Grafana/SSO.

Keputusan bisnis terbuka tidak memblokir pengerjaan registry dan stub: uji integrasi dengan dummy dan mock dulu, baru menjalankan adapter live setelah izin.
