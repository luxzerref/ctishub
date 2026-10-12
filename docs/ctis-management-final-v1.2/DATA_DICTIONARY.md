# Data dictionary V1.2 — CTIS Hub (semua modul target V1)

**Kunci:** `id` UUID primary key; seluruh objek penting `created_at/created_by/updated_at`, `archived_at` bila relevan; audit append-only di tabel terpisah; data privat berlabel klasifikasi. Tabel dan permission final diputuskan arsitek + pemilik data. Nilai status riil bersumber dari SOP, bukan screenshot.

## 1. Identitas, otorisasi, referensi, audit

| Tabel | Field utama | Kebijakan |
|---|---|---|
| `users` | `id`, `identity_subject`, `display_name`, `active` | IdP subject unik; tanpa password bila pakai OIDC |
| `roles`, `permissions`, `user_roles` | `role_code`, `permission_code`, relasi | izin resource + action; default deny |
| `user_assignments` | `user_id`, `stakeholder_id?`, `activity_id?`, `role_scope` | scope per entitas, bukan hanya kelompok menu |
| `sectors` | `code`, `name`, `display_order`, `active` | stakeholder satu sektor utama untuk statistik deduplicated |
| `audit_logs` | `actor_id`, `action`, `entity_type/id`, `occurred_at`, `result`, `request_id`, `metadata_redacted` | catat mutasi, ekspor, approval, unduh, akses gagal; no secret |
| `notifications` | `recipient_id`, `type`, `resource_type/id`, `scheduled_at`, `delivered_at`, `dedupe_key` | in-app, idempotent |
| `approval_steps` | `resource_type/id`, `sequence`, `assigned_role/user`, `decision`, `decided_at`, `version` | pisahkan maker/checker; keputusan tercatat |

## 2. Stakeholder dan workflow **custom dari SOP-001**

| Tabel | Field utama | Constraint/definisi |
|---|---|---|
| `stakeholders` | `id`, `stakeholder_code`, `name`, `alias`, `sector_id`, `submitted_at`, `implemented_at`, `internal_pic_id`, `archived_at` | kode stabil unik; tanggal implementasi tervalidasi; jangan simpan stage sebagai enum tetap |
| `stakeholder_contacts` | `stakeholder_id`, `name`, `role`, `email`, `phone`, `classification` | PII restricted; per-record permission |
| `workflow_definitions` | `id`, `code`, `name`, `scope`, `active` | satu/lebih skema sesuai SOP; tidak diasumsikan sama untuk semua |
| `workflow_versions` | `id`, `workflow_definition_id`, `version`, `state`, `valid_from`, `published_by` | `DRAFT/PUBLISHED/RETIRED`; historis tetap dapat dibaca |
| `workflow_stages` | `id`, `workflow_version_id`, `stage_key`, `label`, `sort_order`, `is_terminal`, `display_color` | label/kode tahap **ditentukan SOP**, tidak di-hardcode |
| `workflow_transitions` | `id`, `workflow_version_id`, `from_stage_id`, `to_stage_id`, `required_permission`, `requires_reason`, `requires_approval` | referensi stage harus dari workflow version sama; dead-end ditinjau |
| `workflow_milestone_templates` | `id`, `workflow_version_id`, `stage_id?`, `title`, `evidence_required`, `sort_order` | checklist dapat terkait tahap atau global |
| `stakeholder_workflow_instances` | `id`, `stakeholder_id`, `workflow_version_id`, `current_stage_id`, `row_version`, `started_at`, `finished_at?` | satu instance aktif per skema, `row_version` untuk optimistic lock |
| `stakeholder_stage_events` | `instance_id`, `from_stage_id?`, `to_stage_id`, `actor_id`, `occurred_at`, `reason`, `approved_by?` | append-only; transisi + `current_stage_id` di-update dalam transaksi atomik |
| `stakeholder_milestones` | `instance_id`, `template_id`, `status`, `owner_id`, `due_at`, `completed_at`, `evidence_document_id` | status milestone terpisah dari stage dan service state |

**Aturan reporting:** filter memakai `stage_id` + identitas workflow version (atau agregasi lintas versi melalui mapping resmi yang diaudit). `by_stage` adalah **array dinamis** dengan stage id/label/count, bukan `{MINAT:…, IMPLEMENTASI:…}`. Record historis tanpa mapping yang sah masuk kategori `UNMAPPED/NEEDS_REVIEW`, jangan dihilangkan diam-diam. Target grafik sektor = stakeholder unik pada scope yang sama. Tahun implementasi berasal dari tanggal yang disahkan, bukan waktu stage event otomatis.

## 3. Kegiatan, tugas, kalender, notula

| Tabel | Field utama | Aturan |
|---|---|---|
| `activities` | `title`, `category`, `start_at`, `end_at`, `timezone`, `owner_id`, `status`, `venue`, `outcome` | dates UTC, display WIB; `end_at >= start_at`; status kegiatan terpisah dari progress stakeholder |
| `activity_stakeholders` | `activity_id`, `stakeholder_id` | N:M, tidak menggandakan stakeholder KPI |
| `activity_assignees` | `activity_id`, `user_id`, `responsibility` | N:M, access by assignment |
| `tasks` | `title`, `activity_id?`, `stakeholder_id?`, `owner_id`, `due_at`, `status`, `priority` | checklist dapat terkait kegiatan/stakeholder |
| `activity_outcomes` | `activity_id`, `summary`, `follow_up`, `document_id?`, `verified_by?` | hasil/notula dan bukti |

## 4. NDA, persuratan, arsip

| Tabel | Field utama | Aturan |
|---|---|---|
| `nda_agreements` | `stakeholder_id`, `nda_number`, `signed_at`, `effective_at`, `expires_at`, `status`, `previous_agreement_id`, `document_id`, `classification` | nomor unik menurut namespace resmi, renewal = record baru berelasi |
| `correspondences` | `direction`, `letter_number`, `subject`, `letter_date`, `sender`, `recipient`, `stakeholder_id?`, `activity_id?`, `status`, `document_id?` | nomor resmi dan perihal; scope oleh kewenangan |
| `documents` | `storage_key`, `name`, `mime_type`, `size_bytes`, `sha256`, `classification`, `scan_status`, `version`, `retention_until` | file di private object storage; unduh signed dan authorized; no public bucket |
| `document_links` | `document_id`, `resource_type`, `resource_id`, `purpose` | tautan ke NDA/kegiatan/biaya/IP dll |

## 5. Feeds, IP/CIDR, whitelist, CSIRT

| Tabel | Field utama | Aturan |
|---|---|---|
| `feed_reports` | `stakeholder_id`, `feed_type`, `period_start/end`, `received_at`, `record_count`, `validation_status`, `reference_uri`, `document_id` | metadata laporan dulu; jangan raw IOC tanpa izin/desain |
| `stakeholder_ip_assets` | `stakeholder_id`, `ip_cidr`, `ip_version`, `label`, `verified_at`, `classification` | dapat pakai tipe `inet/cidr`; validasi range & overlapping dengan peringatan |
| `whitelist_requests` | `stakeholder_ip_asset_id`, `purpose`, `requester_id`, `reviewer_id`, `status`, `valid_from/until`, `applied_at`, `revoked_at`, `evidence_document_id` | satu tabel UI dengan IP, tetapi 1:N historical approvals, bukan boolean pada aset; approval ≠ firewall execution |
| `stakeholder_csirts` | `stakeholder_id`, `csirt_name`, `status`, `contact_id`, `website`, `last_verified_at` | istilah/status final mengikuti klasifikasi bisnis, bukan satu boolean |

## 6. Inventaris, infrastruktur, Grafana

| Tabel | Field utama | Aturan |
|---|---|---|
| `ctis_assets` | `asset_code`, `name`, `category`, `serial_number`, `location`, `owner_id`, `custodian_id`, `status`, `classification` | inventaris CTIS terpisah dari IP stakeholder |
| `asset_maintenance` | `asset_id`, `scheduled_at`, `performed_at`, `vendor?`, `notes`, `document_id?` | riwayat inspeksi/maintenance |
| `infrastructure_services` | `service_code`, `name`, `environment`, `asset_id`, `grafana_dashboard_uid?`, `monitoring_link`, `owner_id` | token Grafana di secret store, bukan DB/frontend |
| `infrastructure_health_samples` | `service_id`, `state`, `checked_at`, `source`, `latency_ms?`, `metrics_summary_json?` | retention dan agregasi, stale-aware; `UNKNOWN` != `DOWN` |

## 7. Keuangan, pencairan, kas, perjalanan dinas **wajib V1**

| Tabel | Field utama | Aturan |
|---|---|---|
| `budgets` | `activity_id?`, `period`, `title`, `currency`, `status`, `version`, `submitted_by`, `approved_by?` | RAB terhubung kegiatan; revisi berversi |
| `budget_items` | `budget_id`, `description`, `quantity_decimal`, `unit`, `unit_price_minor`, `account_code` | total sum item, IDR integer minor atau DECIMAL fixed |
| `expense_claims` | `budget_id?`, `activity_id?`, `amount_minor`, `status`, `submitted_by`, `evidence_document_id?` | claim & review terpisah |
| `disbursement_requests` | `expense_claim_id?`, `requested_amount_minor`, `status`, `approved_by?`, `external_reference?` | record internal, bukan instruksi transfer uang |
| `cash_ledger_entries` | `entry_date`, `direction`, `amount_minor`, `purpose`, `reference_type/id`, `posted_by`, `reversal_of_id?` | append-only, koreksi reversal; saldo dihitung dari posting sah |
| `travel_orders` | `activity_id`, `traveler_id`, `assignment_letter_id?`, `depart_at`, `return_at`, `status`, `budget_id?`, `spj_document_id?` | alur SPT/SPPD/SPJ ikut SOP resmi; approval wajib bila relevan |

## 8. Integration Hub: external metadata, sinkronisasi, notifikasi

| Tabel | Field utama | Aturan |
|---|---|---|
| `integration_connections` | `provider_key`, `label`, `mode`, `enabled`, `capabilities_json`, `secret_ref`, `last_health_at`, `state`, `owner_id` | `config_json` hanya nonsecret allowlist; secret live bukan field DB |
| `integration_sync_runs` | `connection_id`, `job_type`, `cursor`, `started_at`, `finished_at`, `state`, `counts_json`, `sanitized_error`, `correlation_id` | checkpoint setelah commit, retry log dan freshness |
| `integration_entity_mappings` | `provider`, `external_id`, `external_type`, `local_entity_type/id`, `mapping_type`, `verified_by/at` | mapping organisasi/identitas perlu verifikasi; uniqueness provider+external_id menurut scope |
| `stakeholder_cti_links` | `stakeholder_id`, `provider`, `external_type/id`, `classification`, `external_url_ref`, `linked_by/at` | hanya metadata/ref; jangan menyimpan raw IOC default |
| `notification_routes` | `provider`, `event_type`, `channel_ref`, `template_key`, `allowed_classification`, `enabled` | tujuan harus di-allowlist & disetujui |
| `outbox_events` | `event_id`, `event_type`, `schema_version`, `payload_minimal_json`, `classification`, `created_at`, `delivered_at` | transactional outbox, replay/dedup, no sensitive payload |
| `notification_deliveries` | `event_id`, `route_id`, `idempotency_key`, `attempts`, `state`, `last_attempt_at` | idempotent, redacted logs; no message secrets |
| `integration_dead_letters` | `job_or_event_id`, `sanitized_reason`, `created_at`, `replayed_at`, `state` | admin-only, retention |

**Owner contract:** CTIS menguasai data stakeholder/keuangan; OpenCTI/MISP menguasai threat intel; Telegram/Discord hanya transport notifikasi berizin; Grafana sumber monitoring. Detail ada di `INTEGRATION_HUB.md`. Template migration diperiksa arsitek/SEC-001/INT-001 sebelum produksi.

## 9. Integrity & security constraints

1. Key/nomor unik memakai namespace & locking/sequence resmi; **jangan** `MAX+1`.
2. Mutasi stage+history, approval+state, kas+ledger dijalankan dalam transaksi atomik.
3. Status bisnis disimpan dalam skema eksplisit / reference tables, bukan perluasan sembarang enum di frontend.
4. Audit file upload/download, export, login gagal, role change, stage, approval, financial postings.
5. Kontrak data import: `dry_run -> preview -> approve -> commit`; idempotency keys + per-row error.
6. Semua list, count, export, dan drill-down memakai scope auth yang sama; jangan membuat UI menyamarkan data yang masih bocor dari API.
7. Soft delete/arsip dan retensi dokumen sesuai kebijakan; nilai buku kas ter-posting tidak boleh hilang.
8. Saat SOP baru diterbitkan, versi lama tetap ada; mapping/migrasi instance eksplisit dengan audit.

## 10. Data migration

Master data resmi → CSV/XLSX terotorisasi → mapping sektor/SOP/role → preview + validasi duplikat → persetujuan → impor idempoten → rekonsiliasi total. Data riil dan file rahasia **tidak** dimasukkan ke prompt AI publik.
