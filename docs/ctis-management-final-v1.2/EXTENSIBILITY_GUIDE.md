# CTIS Hub — Panduan Menambah Menu, Fitur, API, & Konektor

**Tujuan:** setiap developer/AI baru dapat menambah modul CTIS secara konsisten **tanpa mengubah banyak file global atau merusak fitur lama**. Ini *modular monolith with module registry*, bukan runtime plugin marketplace yang mengeksekusi kode pihak ketiga tak tepercaya.

**Aturan:** modul harus terdiri dari **route + UI + authorization + service + repository + migration bila perlu + OpenAPI + test + docs**. Hanya menambah menu **tidak** membuat fitur siap produksi.

## 1. Prinsip arsitektur

1. **Domain first**: stakeholder, kegiatan, surat/NDA, finance, feeds, asset, integration punya folder `src/modules/{domain}` sendiri; modul tidak boleh query tabel milik domain lain secara bebas. Gunakan service interface atau query/read model terkoordinasi.
2. **Registry navigasi** satu sumber: `src/config/navigation.ts`; mendefinisikan label, icon key, route, permission, group, behavior `link` atau `group`. **Stakeholder adalah `link` ke `/stakeholders`** bukan `group`.
3. **Module manifest** deklaratif: id, owner, featureFlag, requiredPermissions, routes, navItem?, API tags, events, migrations, docs. Tipe di `examples/feature-manifest.ts`.
4. **Feature flags** digunakan untuk menyembunyikan fitur belum diluncurkan; backend tetap menolak akses meskipun flag disembunyikan di UI.
5. **Permission server-side** dan scope data wajib divalidasi setiap endpoint. Menu hanya sebagai navigasi, bukan boundary keamanan.
6. **API versioned** (`/api/v1`) berdasarkan kontrak `API_CONTRACT.yaml`, error/pagination/filter seragam, schema validation. Perubahan breaking pakai `/api/v2` atau migrasi yang disetujui.
7. **DB change** melalui migration review, tidak menjalankan destructive schema push di produksi. Preserve audit/history, backup dulu, buat rollback.
8. **Event integration** melalui outbox + adapter; hindari async fire-and-forget di React/request handler, hindari memanggil Telegram/OpenCTI langsung dalam DB transaction.
9. **Satu owner lintas AI** untuk file global navigation, theme, auth, DB schema, OpenAPI, CI. AI per domain mengirim patch/PR; integrator yang merge.

## 2. Struktur proyek target

```text
ctis-hub/
├─ docs/
│  ├─ PRD_FINAL.md
│  ├─ INFORMATION_ARCHITECTURE.md
│  ├─ EXTENSIBILITY_GUIDE.md
│  ├─ INTEGRATION_HUB.md
│  ├─ API_CONTRACT.yaml
│  └─ adr/ADR-*.md
├─ src/
│  ├─ app/
│  │  ├─ (app)/stakeholders/page.tsx              # tabel langsung
│  │  ├─ (app)/stakeholders/[id]/page.tsx         # profil dengan tab
│  │  ├─ (app)/admin/integrations/page.tsx
│  │  └─ api/v1/                                 # route handlers
│  ├─ config/
│  │  ├─ navigation.ts                           # satu registry sidebar
│  │  └─ features.ts                             # feature flags
│  ├─ modules/
│  │  ├─ stakeholders/
│  │  │  ├─ domain/{types,policy,events}.ts
│  │  │  ├─ application/{queries,commands}.ts
│  │  │  ├─ infra/{repository,mappers}.ts
│  │  │  ├─ ui/{StakeholderTable,ProfileTabs}.tsx
│  │  │  └─ index.ts
│  │  ├─ activities/...
│  │  ├─ documents/...
│  │  └─ integrations/
│  │     ├─ core/{registry,types,policy,worker}.ts
│  │     └─ adapters/{opencti,misp,telegram,discord,grafana}.ts
│  ├─ components/{layout,ui}/
│  └─ lib/{auth,db,audit,outbox,config,validation}/
├─ prisma/{schema.prisma,migrations/}
├─ tests/{unit,integration,contract,e2e,security}/
├─ deployment/{compose,reverse-proxy,backup}/
└─ .env.example                                # nama variable; bukan secret
```

Contoh folder bukan scaffold yang sudah dibangun; sebagian nama file adalah target struktur yang dikerjakan melalui tiket coding.

## 3. Cara menambah menu baru — contoh modul "Manajemen Risiko"

### A. Keputusan produk (wajib sebelum coding)

Tulis ringkasan `Feature Spec`: tujuan, siapa pengguna/role, proses dan definisi data, halaman, field, approval, apakah memengaruhi dashboard, apa yang keluar ke integrasi eksternal, test acceptance. Buat ADR bila mengubah navigasi 8 kelompok, DB lintas domain, atau klasifikasi.

**Bila hanya halaman dalam kelompok ada:** letakkan di bawah kelompok yang paling relevan, misal `Pelaporan > Analisis Risiko`. **Bila fitur stakeholder-spesifik:** gunakan **tab/detail stakeholder** terlebih dulu, jangan otomatis tambah sidebar group. **Bila integrasi provider baru:** cukup kartu provider di `Administrasi > Integrasi & Otomasi`.

### B. Deklarasi manifest + navigasi

`FeatureManifest` contoh di `examples/feature-manifest.ts`. Nilai `nav.kind`:

- `link`: langsung menuju URL; contoh `Stakeholder` → `/stakeholders`.
- `group`: expandable dan berisi daftar link children; contoh `Administrasi`.
- `hidden`: halaman akses lewat detail/link saja, tanpa item sidebar; contoh `/stakeholders/[id]`.

Tentukan `permission` yang harus dimiliki user agar menu terlihat. **Backend memverifikasi ulang permission tersebut**. Jangan mengembangkan nav items dari DB bebas tanpa allowlist/approval karena route/permission merupakan bagian code review.

### C. Buat struktur modul dan route

- Tambah domain types + Zod input schema di `src/modules/risk/`.
- Tambah repository dan service. Jangan mengimpor Prisma client dari React component; gunakan server-side service.
- Jika ada DB table: migration SQL/Prisma reviewed dengan foreign key/uniqueness/check; script data backfill jika diperlukan.
- Tambah route `/api/v1/risks` GET/POST dan `/api/v1/risks/{id}` GET/PATCH dengan auth scope, logging, rate-limit, pagination.
- Tambah halaman `/risks` yang memanggil kontrak tersebut; gunakan komponen sistem (`DataTable`, `FilterToolbar`, `FormDrawer`, `ActivityTimeline`).
- Tambah link di menu group existing atau tab stakeholder sesuai IA.

### D. Update kontrak dan dokumentasi

- Tambahkan operasi ke `API_CONTRACT.yaml`, schema request/response, example sintetik, `401/403/404/409/422` sesuai operasi, dan `operationId` unik.
- Daftar permission di `API_CATALOG_V1.md`, entitas di `DATA_DICTIONARY.md`, alur navigasi `INFORMATION_ARCHITECTURE.md`, acceptance PRD jika scope berubah.
- Jika modul menerbitkan event, buat schema `risk.created.v1` dan daftar di event registry; append event atomik bersama transaksi data.

### E. Pengujian dan penyebaran

Unit schema/service; integration DB; contract API; e2e user flow; negatif RBAC/IDOR/BOLA/export; loading/error/empty; regression dashboard; migration up/down; feature flag disabled; observability; release note. Aktifkan flag hanya sesudah approval + backup + deployment smoke test.

## 4. Cara menambah kolom tabel stakeholder

Contoh butuh `tanggal_kerja_sama`:

1. Tentukan pemilik data, tipe `date` dan apakah historis/sensitif; pastikan tidak tumpang tindih dengan NDA.
2. Tambah field DB melalui additive migration jika memang data baru (atau derived view jika bisa dihitung dari NDA).
3. Tambah mapping authorized `StakeholderListRow` (backend), search/sort/filter bila dibutuhkan; update OpenAPI.
4. Daftarkan kolom di registry `stakeholderTableColumns` (id stable, header, renderer, permission, optional export); default visibility sebaiknya `false` jika jarang dipakai.
5. Tambah test permission field, sort, CSV export, null handling; update data dictionary.

Kolom ringkasan whitelist di tabel utama **derived** dari tab `Aset IP & Whitelist`, bukan copy `is_whitelisted` sebagai sumber data baru. Demikian juga feeds/NDA/CSIRT 1:N: gunakan read-model agregasi satu baris per stakeholder, bukan join mentah yang menduplikasi stakeholder.

## 5. Cara menambah integrasi baru — contoh internal SIEM

1. Klasifikasikan integrasi: `read_only` (pull), `notify` (push), `write_back` (mutation dengan approval), atau `inbound` (webhook/poll).
2. Tetapkan approval INT-xxx, pemilik system, data fields, tingkat klasifikasi, API/auth/version, network route, secret_ref, jadwal, limit dan SLA.
3. Buat adapter `src/modules/integrations/adapters/siem.ts` sesuai `examples/connector-contract.ts`.
4. Daftarkan `provider_key: siem` di registry server, tampilkan otomatis di **kartu integrasi** tanpa menu baru.
5. Tambahkan migrasi hanya jika data mapping khusus tidak tertampung; hindari tabel duplikasi semu.
6. Test mock 200, 401/403, 429, timeout, pagination, duplicate event, retry, invalid TLS, sensitive data redaction, disabled flag.
7. Aktivasi hanya dengan connection config terkontrol + service account + scope paling sedikit + log/audit.

**Provider adapter bukan extension yang dapat dimuat dari package remote secara dinamis saat runtime.** Seluruh kode adapter harus direview/CI dan dirilis via deployment yang dikontrol.

## 6. Template endpoint API (berbasis desain, bukan implementasi siap pakai)

```ts
// GET /api/v1/risks?page=1&page_size=20
// 1. requireAuthenticatedActor()
// 2. authorize(actor, 'risks:read', orgScope, classification)
// 3. parse/validate query (Zod), allowlist sort
// 4. service.listRisks({ actor, scope, filters, pagination })
// 5. respond: { data: RiskDTO[], meta: {page, page_size, total, total_pages} }
// 6. audit mutasi/akses khusus sesuai kebijakan
// Error: { error: { code, message, request_id } }
```

Jangan membungkus semua endpoint dengan `try/catch` yang mengembalikan 200 pada error; gunakan centralized error middleware/helper, CSP, CSRF untuk mutasi cookie-session, logging redacted, audit per operasi.

## 7. Template checklist setiap tiket AI coding

```markdown
### Feature ticket: CTIS-FEAT-xxx
- Goal / User Story:
- Owner AI + Reviewer manusia:
- Modul & file ownership:
- Input API/schema yang sudah disetujui:
- Permintaan perubahan Prisma/migration? [ ] Ya [ ] Tidak
- Perubahan menu/role/flag? [ ] Ya [ ] Tidak
- Unit tests:
- Integration/API contract tests:
- Negative security tests:
- E2E screenshots / acceptance:
- Dokumentasi yang berubah:
- Rollback & feature-flag plan:
- Definition of Done:
```

## 8. Kebijakan versioning/deprecation

API internal selalu punya versi major dalam path. Penambahan field optional biasanya non-breaking; menghapus/mengganti field/enum error atau mengubah akses butuh review dan versioning. Database deploy via expand-migrate-contract, jangan rename/drop sebelum semua consumers siap. Event schema punya suffix versi (`activity.scheduled.v1`) dan harus kompatibel dengan worker yang tertinggal. Update UI menu bukan alasan mengubah external IDs atau kehilangan histori.

## 9. Tugas AI yang ideal saat menambah fitur

- **AI Product/Architect**: memetakan kebutuhan, menu/route, data ownership, API, ADR.
- **AI Backend**: schema, migration, service, policy, route handler, unit/integration tests.
- **AI Frontend**: halaman/tab, DataTable, form, accessibility, data fetching dari OpenAPI, E2E.
- **AI Integration**: adapter/worker, retry/sync, mapping, redaction, mock provider tests.
- **AI Security/QA**: threat modeling, abuse cases, data sharing classification, negative tests, readiness.
- **Human integrator/maintainer**: code review, migrations, branch merges, secret activation, UAT, releases.

Jangan memecah satu Prisma schema, `API_CONTRACT.yaml`, navigation registry, auth policy menjadi edit paralel oleh banyak AI tanpa satu owner merge. Gunakan branch/tiket terpisah dan CI sebelum merge.

## 10. Definition of Done (ringkas)

[ ] Fitur memenuhi user flow/AC, UI dalam tema Cosmic Pixel yang tetap terbaca.  
[ ] Role/scope/classification dites melalui API termasuk kasus negatif.  
[ ] OpenAPI/schema/data dictionary/manifest/ADR diperbarui.  
[ ] Tidak ada credential/PII/internal IP di source/test/log/prompt.  
[ ] Lint, typecheck, unit, integration, E2E, dependency/security scan lulus.  
[ ] Migrasi/rollback serta observability tersedia.  
[ ] Reviewer berwenang menandatangani perubahan; feature flag diaktifkan setelah review.
