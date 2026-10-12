# Technical Architecture V1.2 — CTIS Hub (Private VM, Full-scope V1)

## Architectural decisions

- **Aplikasi:** internal tim CTIS, single-organization, tidak mempunyai publik signup, tenant billing, atau fitur self-service SaaS publik.
- **Deployment:** VM/server internal; HTTPS melalui reverse proxy privat; akses melalui intranet/VPN/SSO; DB/object store tak terpublikasi.
- **Full scope:** seluruh domain selesai sebagai **satu V1 lengkap**; implementasi dapat diparalelkan oleh AI setelah kontrak dan ownership disepakati.
- **Progress:** engine workflow konfigurabel + versi (`workflow_versions`, `workflow_stages`, `workflow_transitions`) karena SOP khusus **belum diberikan**. Jangan membuat enum tetap stage dari screenshot.
- **Pola:** **modular monolith** satu Next.js codebase + PostgreSQL, bukan beberapa backend/microservice yang berebut state.
- **Navigation rule:** `Stakeholder` adalah *link* langsung `/stakeholders`, detail `/stakeholders/[id]` memakai tabs. Aset IP dan whitelist ditampilkan satu tabel, tetapi history approval backend tidak dilebur menjadi boolean.
- **Extensibility:** registry modul/permission/nav di source control, kontrak `/api/v1`, feature flags, migrasi dan tests; lihat `EXTENSIBILITY_GUIDE.md`.
- **Integration Hub:** `Administrasi > Integrasi & Otomasi`, provider adapters OpenCTI/MISP (read-only metadata), Telegram/Discord (outbound notifikasi), Grafana (read-only), worker + outbox + mapping + secrets server-only.

## Stack baseline

| Lapisan | Solusi | Alasan |
|---|---|---|
| Frontend | Next.js App Router + React/TypeScript strict | SSR/SPA, routes, komponen, tipe terpusat |
| Styling | Tailwind + komponen aksesibel, tema Cosmic Pixel | tema konsisten, data-first |
| Data display | TanStack Table + Recharts | filter/paging, grafik sektor/tahun |
| Forms | React Hook Form + Zod | validasi dua sisi |
| Backend | Next.js Route Handlers + modular services di `src/modules` | modular tanpa overhead microservice |
| DB | PostgreSQL privat + Prisma ORM | transaksi, constraint, migrations |
| File | private S3-compatible storage on-prem | NDA dan bukti SPJ tidak masuk folder publik |
| Login | OIDC IdP organisasi / Keycloak privat bila disetujui + MFA | identitas, sessions, role server-side |
| Monitoring | Grafana existing + adapter server-side read-only | health ringkas, link privat, stale-aware |
| Job | scheduler + worker terpisah dengan transactional outbox PostgreSQL | NDA/agenda, sync CTI, notifikasi idempotent, retry, dead letter; tidak wajib queue broker dari hari pertama |
| Integrasi | TypeScript connector registry + server-side adapters | OpenCTI GraphQL, MISP REST, Telegram Bot API, Discord webhook, Grafana API; disable default |
| Delivery | private git + CI + Docker Compose pilot internal | mudah direview dan dioperasikan |

Version exact dipin dari release stabil yang kompatibel saat implementasi; jangan hardcode versi asumtif sebelum cek lingkungan.

## Diagram sistem

```mermaid
flowchart TB
  U[Pengguna CTIS] --> NET[VPN/Intranet + TLS reverse proxy]
  NET --> APP[CTIS Hub Next.js UI + API]
  APP --> IDP[OIDC / MFA internal]
  APP --> AUTH[RBAC + scope + classification]
  AUTH --> PG[(PostgreSQL privat)]
  AUTH --> S3[(Private file storage)]
  AUTH --> AUD[Audit events]
  APP --> JOB[Reminder scheduler]
  APP --> OUT[(Transactional outbox)]
  OUT --> IW[Integration worker]
  IW --> CTI[OpenCTI / MISP read-only]
  IW --> MSG[Telegram / Discord notifications]
  IW --> SEC[Private secret references]
  APP --> METRIC[Read-only metrics adapter]
  METRIC --> GRAF[Grafana/Prometheus privat]
  JOB --> PG
```

Backend tidak membocorkan database access URL, NDA, Grafana token, data internal atau user secret ke browser. TLS dan policy berlaku bahkan jika berada dalam VPN.

## Folder ownership untuk banyak AI

```text
ctis-hub/
  docs/{PRD_FINAL.md,DECISIONS.md,ARCHITECTURE.md,API_CONTRACT.yaml,ADRs/}
  src/
    app/{(auth)/, (app)/, api/v1/}
    config/{navigation.ts,features.ts}
    components/{ui/,layout/,dashboard/,stakeholders/,activities/,documents/,finance/,infrastructure/}
    modules/{auth/,workflows/,stakeholders/,activities/,documents/,feeds/,whitelist/,csirts/,assets/,finance/,infrastructure/,reports/,admin/,integrations/}
    modules/integrations/{core/,adapters/{opencti,misp,telegram,discord,grafana}.ts}
    lib/{db/,audit/,auth/,storage/,validation/,config/}
  prisma/{schema.prisma,migrations/,seed.ts}
  tests/{unit/,integration/,e2e/,security/}
  deployment/{compose/,reverse-proxy/,backup/}
  public/assets/          # hanya aset yang boleh digunakan
  .env.example             # tidak berisi credential
  package.json
```

**Lock ownership:** hanya AI Architect/Integrator yang menyetujui `prisma/schema.prisma`, migration global, role/permission, kontrak OpenAPI, token CSS global. AI Frontend tidak membuat field backend baru tanpa kontrak.

## Workflow state machine SOP-001

- `workflow_definition` → beberapa `workflow_version` (draft/published/retired); tiap versi punya stages dan allowed transitions.
- `stakeholder_workflow_instance` menyimpan `workflow_version_id`, `current_stage_id`, dan `row_version`; `stakeholder_stage_events` append-only.
- Perubahan stage API menerima `target_stage_id`, `expected_version`, `reason`; backend memverifikasi auth, aturan transisi/approval/bukti, lalu mutate+audit dalam satu transaksi.
- Stage yang tak lagi berlaku tidak hilang dari histori; migrasi workflow harus explicit. Dashboard memakai stage per workflow version yang disepakati, bukan default angka 4.
- **BLOCKED sampai SOP:** definisi stage resmi, mapping Excel lama, kriteria 'implementasi per tahun', dan approval per transisi.

## API-first contract

- Prefix `/api/v1`, field JSON `snake_case`, generic error `{error:{code,message,request_id}}`, server-side pagination/sorting, `Idempotency-Key` untuk mutasi rentan pengulangan.
- `API_CONTRACT.yaml` memuat kontrak inti dan registry endpoint V1; `API_CATALOG_V1.md` mencatat permission/owner tiap domain. Detail resource mutasi yang menunggu SEC/SOP/FIN wajib disahkan sebelum diparalelkan.
- Semua service memvalidasi `actor`, `permission`, `resource`, `scope`, `classification`. Frontend hanya konsumsi API; data demo sintetis mengikuti kontrak.
- Grafik agregat dihitung di backend di atas dataset/filter yang sama dengan tabel; gunakan `COUNT(DISTINCT stakeholder.id)` dan kategori `unmapped` eksplisit.

## Data plane dan transactional guarantees

- Pemisahan `stakeholders` vs `workflow_instances`, `nda`, `feed_reports`, `stakeholder_ip_assets` vs `ctis_assets`, `budgets` vs `cash_ledger_entries`, dan `monitoring_samples`.
- **Aset IP & Whitelist satu UI tab**, model relasional tetap `stakeholder_ip_assets` 1:N `whitelist_requests`, keputusan dan eksekusi (untuk audit).
- **Konektor:** `integration_connections`, `integration_sync_runs`, `integration_entity_mappings`, `stakeholder_cti_links`, `notification_routes`, `outbox_events`, `notification_deliveries`; no plaintext tokens in DB.
- Ledger kas dibukukan sebagai append-only, koreksi reversal tercatat; aritmetika IDR `BIGINT` minor/DECIMAL fixed, tidak `float`.
- Approval maker-checker per resource; keputusan persetujuan tidak sama dengan eksekusi pembayaran/firewall.
- Import legacy memakai stage dry-run, dedupe, approval, commit idempotent, report baris invalid, dan rekonsiliasi agregat.

## Integrasi Grafana (wajib V1)

1. Server CTIS memuat daftar layanan dan **tautan Grafana privat** yang telah diautentikasi; URL tidak perlu memasukkan token.
2. Adapter read-only di backend mengonsumsi API Grafana atau sumber metrics resmi, memproyeksikan subset CPU/RAM/disk/uptime, memberi `source` + `checked_at` + `status` (HEALTHY/DEGRADED/DOWN/STALE/UNKNOWN); cache dan timeout.
3. Jika API Grafana belum tersedia, buat adapter kontrak/mock lokal selama coding; **integrasi riil harus diuji sebelum sign-off V1**. Jangan menyebut mock sebagai produksi.
4. Embed iframe **bukan kewajiban**: review CSP, cookies, OIDC, origin dan clickjacking terlebih dulu. Tidak pernah mengaktifkan Grafana anonymous/public hanya untuk bisa di-embed.

## External Integrations (OpenCTI/MISP/Telegram/Discord)

`INTEGRATION_HUB.md` menjelaskan mode/protocol/permissions. Konektor hidup di backend/worker, tidak membuat fetch credential di React/browser. Default read-only CTI, default notifikasi eksternal disabled, egress allowlist + TLS verification; outbound async memakai `outbox_events`, retry/backoff, idempotency, dead-letter, audit dan manual disable. **Jangan menduplikasi ingest MISP yang sudah ada di OpenCTI**. Data CTIS tetap sumber profil stakeholder/progress/finance; hanya external link/metadata yang boleh disimpan setelah policy. Token disimpan di secrets reference yang dibatasi dan tidak pernah dimuat ke prompt AI.

Telegram inbound jika perlu dapat melalui long-polling worker privat; Discord inbound command memerlukan bot/gateway/approved design. Fitur tersebut tidak diaktifkan otomatis pada V1. OpenCTI dan MISP harus diverifikasi versi instansi sebelum menulis query GraphQL/restSearch.

## Security and ops baseline

- Private network + HTTPS + no DB public ports. Auth OIDC/MFA jika IdP mendukung; tidak ada self-register.
- RBAC + per-resource scope/classification, default deny; status keuangan, IP, NDA dan exports adalah sensitive operations.
- CSRF/session, rate limit, file upload validation (MIME/extension/magic bytes/size/AV scan), private storage, authorized download, audit, redact logs.
- Secret manager / env deployment yang dibatasi, bukan public env, git, seed, AI prompts, atau browser requests.
- Migrasi schema review, backup DB+object store, encrypted backups, **restore drill**, rollback plan; health & metrics tidak membocorkan detail internal ke anonymous users.
- VM sizing, RPO/RTO, retention, backup frequency dan backup encryption harus dikonfirmasi owner/ops dari kebutuhan riil, jangan diisi angka arbitrary.
- Tests: unit, integration, E2E, authorization negatives (IDOR/BOLA, approval bypass, export), financial reconciliation, Grafana stale, SOP version migration.

## Delivery gates: satu target V1, integrasi teratur

G0: bootstrap repo/testing/db → G1: auth/contracts/master workflow tables+extension registry → G2: stakeholder direct table+profile/dashboard/kegiatan → G3: NDA/feeds/IP/CSIRT, finance/assets/Grafana dan Integration Hub (OpenCTI/MISP/Telegram/Discord) terhubung dengan test accounts yang disetujui → G4: SOP + SEC/INT/FIN approvals, security/UAT/backup, release V1.

Gate bukan rilis terpisah, melainkan checkpoint internal untuk membagi kerja. Bisa memulai design/contract workstream pada saat yang sama, tetapi perubahan schema dan release tetap diserialisasi oleh integrator.
