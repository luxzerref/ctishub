# API catalog — Full target V1 (semua domain)

**Status:** inventory of endpoints dan kontrak per domain yang harus diratifikasi FE/BE/SEC/PO. `API_CONTRACT.yaml` adalah **core baseline + outline**, tidak semua resource mutasi mempunyai request/response final sebelum keputusan SOP-001/SEC-001/FIN-001. API prefix `/api/v1`, menggunakan JSON `snake_case`, session & CSRF untuk mutasi.

| Domain | Endpoint V1 (rencana) | Permission / guard wajib | Gate bisnis |
|---|---|---|---|
| Session | `GET /me` | authenticated user + scope; no secret leak | SEC-001 |
| Referensi | `GET /reference/sectors`, `GET /reference/workflows`, `GET /reference/workflows/{id}/stages` | read reference scoped | SOP-001 untuk published workflow |
| Dashboard | `GET /dashboard/summary`, `/sectors`, `/implementation-years`, `/agenda` | dashboard:read + scope; same filters | SOP-001 untuk capaian |
| Stakeholder | `GET/POST /stakeholders`, `GET/PATCH /stakeholders/{id}` | stakeholder:read/create/update | SEC-001 |
| Progress | `POST /stakeholders/{id}/progress-transitions`, `GET /stakeholders/{id}/progress-events` | stage transition validator + audit/optimistic-lock | SOP-001 |
| Kegiatan | `GET/POST /activities`, `GET/PATCH /activities/{id}`, `GET/POST /tasks` | activity:*; PIC / assignment | role approval if needed |
| NDA | `GET/POST /nda`, `GET/PATCH /nda/{id}` | nda:* + sensitivity + approval | DOC-001, SEC-001 |
| Persuratan | `GET/POST /letters`, `GET/PATCH /letters/{id}` | correspondence:* + scope | DOC-001 |
| Dokumen | `POST /documents/upload-intents`, `POST /documents/{id}/download-intent` | document:* + classification, audit; signed time-bound | SEC-001 |
| Feeds | `GET/POST /feeds`, `GET /feeds/{id}` | feed:* + stakeholder scope | CTI-001 |
| IP stakeholder | `GET/POST /stakeholder-ip-assets`, `GET/PATCH /stakeholder-ip-assets/{id}` | stakeholder_ip:* (restricted) | SEC-001 |
| Whitelist | `GET/POST /whitelist-requests`, `POST /whitelist-requests/{id}/decisions` | whitelist:*; maker-checker | SEC-001 |
| CSIRT | `GET/POST /csirts`, `GET/PATCH /csirts/{id}` | csirt:* | CTI-001 |
| Aset CTIS | `GET/POST /ctis-assets`, `GET/PATCH /ctis-assets/{id}`, `GET/POST /asset-maintenance` | ctis_asset:* | asset code policy |
| Infra | `GET/POST /infrastructure/services`, `GET /infrastructure/health` | infra:read/manage; no browser secret | OPS-001 / private Grafana |
| RAB | `GET/POST /budgets`, `GET/POST /budgets/{id}/items` | budget:*, approval | FIN-001 |
| Realisasi | `GET/POST /expenses`, `GET/POST /disbursements` | expense:*, separate maker/checker | FIN-001 |
| Kas | `GET/POST /cash-ledger`, `POST /cash-ledger/{id}/reverse` | cash:post/reverse; append-only | FIN-001 |
| Perjalanan dinas | `GET/POST /travel-orders`, `GET/PATCH /travel-orders/{id}` | travel:* + confidential attachments | FIN-001 |
| Persetujuan | `POST /approvals/{id}/decisions` | approve on eligible resources, not own if forbidden | SEC-001 / FIN-001 |
| Laporan | `GET /reports/summary`, `POST /reports/exports` | report:read/export, row/column scope, audit | classification matrix |
| Notifikasi | `GET/PATCH /notifications` | own notification only | SEC-001 |
| Admin & audit | `GET/POST /users`, `GET /audit-logs`, admin reference CRUD | admin/authorised auditor only | SEC-001 |

## Standar API lintas domain

- **Responses:** `{ "data": ..., "meta": { ... } }`. Error `{ "error": {"code":"...", "message":"...", "request_id":"..."}}`. Return 401/403/404/409/422 secara konsisten.
- **Data permissions:** item detail, table list, dashboard aggregate, export dan download harus memakai scope dan klasifikasi yang sama.
- **Paging:** `page`, `page_size`; `sort` hanya allowlist; filter via query dengan tipe eksplisit; jangan membocorkan data lewat global search.
- **Concurrency:** mutasi workflow/keuangan memakai `expected_version`, transaksi atomik, idempotency key untuk pembayaran/approval/export/impor yang terjadwal.
- **SOP custom:** filter `stage_id` **dan** `workflow_version_id` bila diperlukan; tidak menggunakan enum tetap. `GET /reference/workflows` hanya mengembalikan workflow yang aktif/authorized.
- **Grafana:** `GET /infrastructure/health` mengembalikan `state`, `checked_at`, `source`, dan nilai ringkasan yang tidak sensitif, dengan status `STALE` jika data terlalu lama.
- **Upload:** alur intent + scan + finalize; tak ada URL bucket publik; download intent hanya setelah izin dicek.

## Contract governance multi-AI

1. Architect mengusulkan schema/endpoint domain berdasarkan PRD/data dictionary; Security mereview permission; PO menyetujui aturan bisnis.
2. Freeze kontrak modul sebelum FE/BE bekerja secara paralel; FE boleh mock dengan skema identik. Perubahan breaking membutuhkan ADR dan update automated contract tests.
3. OpenAPI tidak otomatis menjadi alasan membangun endpoint tanpa policy; semua mutasi sensitif diblokir hingga izin/approval disahkan.
4. **Tidak** mengirim contoh NDA, CIDR produksi, nama orang, data transaksi internal ataupun token sebagai dummy AI.

## Extension and Integration Hub additions — V1.2 (review gate)

| Method | Path | Auth & Use | Contract status |
|---|---|---|---|
| `GET` | `/integrations` | `integrations:read`, sanitized provider connection status | Baseline response |
| `GET` | `/integrations/{provider}/health` | `integrations:read`, latest safe health and last checked | Baseline response |
| `POST` | `/integrations/{provider}/test` | `integrations:test`, admin+CSRF+rate-limit, read-only test | Guarded skeleton, live approval INT-001 |
| `POST` | `/integrations/{provider}/sync` | `integrations:sync`, enqueue idempotent job, no direct write in request | Guarded skeleton, live approval INT-001 |
| `GET` | `/integrations/runs` | `integrations:read`, sanitized job logs, paging | Baseline response |
| `GET` | `/notifications/routes` | `integrations:read`, approved destination and rule metadata | Baseline response |
| `GET` | `/stakeholders/{id}/ip-assets` | `stakeholder-ip:read` + stakeholder scope, one table assets + derived whitelist | Baseline response |
| `GET` | `/stakeholders/{id}/external-links` | `feeds:read` + scope, OpenCTI/MISP entity references only | Baseline response |

**Navigation is NOT the API:** `Stakeholder` is a direct sidebar link `/stakeholders`. The standalone `/stakeholder-ip-assets` and `/whitelist-requests` domain endpoints may remain for backend uses but are not separate sidebar menus. Provider names and role policy can evolve through ADR/OpenAPI review. Sensitive mutation payloads remain blocked until policy approval. See `INTEGRATION_HUB.md` and `EXTENSIBILITY_GUIDE.md`.
