# TIKET CODING PERTAMA — CTIS-DEV-001

**Judul:** Bootstrap repository dan pondasi CTIS Hub untuk VM internal (tanpa business rules)

**Status:** READY NOW · **Prioritas:** tertinggi untuk coding · **Owner:** AI Integrator + AI Full-Stack/OPS · **Effort:** satu perubahan/PR kecil yang dapat dites

**Mengapa pertama?** `CTIS-001` pada backlog terdahulu adalah **pekerjaan product owner** untuk mengesahkan SOP, bukan coding. Itu belum dapat selesai sebelum SOP dikirim. CTIS-DEV-001 aman dilakukan sekarang karena belum memerlukan nama progress, role final, akun Grafana, dokumen nyata maupun nomor surat resmi.

## Objective

Buat sebuah repositori private yang bisa dibangun secara lokal dan dijalankan pada VM internal nanti, dengan toolchain konsisten untuk semua AI. **Tidak** membuat seluruh halaman berfungsi dalam tiket ini, tidak membuat login palsu yang lolos produksi, dan tidak memunculkan data nyata.

## Implementation scope — hanya ticket ini

1. Bootstrap **Next.js App Router + React + TypeScript (strict)**, Tailwind, ESLint, Prettier dan package lockfile; jangan menginstal dependensi yang tidak dibutuhkan.
2. Folder modular yang disepakati: `src/app`, `src/modules`, `src/components`, `src/lib`, `prisma`, `tests`, `docs`, `deployment`.
3. CSS tokens dasar + **pixel grid dark soft pastel cosmic** pada `src/app/globals.css`; heading/logo *CTIS Hub*. Tidak perlu ilustrasi pihak ketiga.
4. Halaman `/` hanya **landing kesiapan local development / login entry placeholder yang aman**, berlabel DEMO. Jangan menyajikan menu data internal tanpa auth guard. AppShell dapat dibuat sebagai komponen tidak-terekspos untuk dipakai sesudah auth selesai.
5. PostgreSQL development melalui Docker Compose yang memetakan port ke `127.0.0.1:5432` (atau tidak dipublish sama sekali jika container terhubung langsung), volume persisten, healthcheck dan user/password **placeholder non-produksi** dari env file yang digitignore. Jangan mendefinisikan schema stakeholder/finance final pada tiket ini.
6. Konfigurasi Prisma client + `schema.prisma` dasar **tanpa enum status bisnis**, tambah satu migrasi baseline hanya jika perlu dan konsisten dengan versi Prisma terpasang.
7. Endpoint kesehatan minimal `/api/health` hanya mengembalikan `{ "status": "ok" }` saat runtime hidup (tanpa query rahasia/versi/dependency credentials); endpoint readiness DB berizin/internal kelak tiket terpisah.
8. Buat `.env.example` berisi nama variabel tanpa secret riil; `.gitignore` untuk `.env*` kecuali contoh, private keys, data dumps, hasil export, logs.
9. Script npm `dev`, `build`, `lint`, `typecheck`, `test`; minimal satu unit test placeholder yang relevan (mis. function murni format date ID/validasi configuration) dan test endpoint/health jika harness tersedia.
10. README lokal: prerequisite Node/Docker, instalasi, menjalankan DB, cara menjalankan Next, troubleshooting; buat `docs/CONTRIBUTING.md` dengan aturan AI ownership dan branch.

## Non-goals / larangan

- Tidak ada import IP/CIDR stakeholder asli, nama pegawai, NDA, data keuangan, credential ataupun seed data produksi.
- Tidak ada auth bypass seperti `isAdmin=true` atau `NEXT_PUBLIC_GRAFANA_TOKEN`.
- Tidak meng-hardcode 4 stage dari screenshot.
- Tidak memasukkan Redis/Hermes/LLM, Grafana, MinIO, Keycloak, atau microservice dalam tiket ini.
- Tidak mengekspose database ke `0.0.0.0`; tidak menjalankan seed/transaksi keuangan produksi.
- Jangan mengedit `PRD_FINAL.md`/`DECISIONS.md` untuk menyesuaikan kenyamanan implementasi.

## Suggested directory tree

```text
ctis-hub/
  src/app/{page.tsx,layout.tsx,globals.css,api/health/route.ts}
  src/components/ui/
  src/modules/
  src/lib/
  prisma/schema.prisma
  tests/unit/
  docs/{PRD_FINAL.md,DECISIONS.md,CONTRIBUTING.md}
  deployment/
  compose.yaml
  .env.example
  .gitignore
  package.json
  README.md
```

## Acceptance / definition of done

- [ ] Repo privat terinisialisasi, `main`/default branch terlindungi bila platform menyediakan; no secrets tracked.
- [ ] `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` semuanya lulus pada lingkungan target yang didokumentasikan.
- [ ] `docker compose up -d db` memberi database development dengan healthcheck `healthy`, hanya akses lokal/internetwork container.
- [ ] `npm run dev`, buka `http://localhost:3000`, tema Cosmic Pixel tampil; `GET /api/health` memberi HTTP 200 dan JSON minimal.
- [ ] Mengakses route data bisnis yang belum ada **tidak** membuka konten sensitif; tidak ada login bypass.
- [ ] Tidak ada hardcoded SOP stage maupun credential; `.env` tidak tercatat dalam git; ada README dan test.
- [ ] AI melampirkan file yang dibuat, patch/commit, output tes sesungguhnya; status `NOT RUN` bila tidak dieksekusi.

**Catatan:** spesifik versi Node/Next/Prisma dipilih dari rilis stabil yang kompatibel pada lingkungan pembangun dan DIPIN dalam `package.json`/lockfile; hindari menebak versi dari dokumen ini.

## Prompt siap-tempel untuk AI coder

> Kamu adalah senior full-stack engineer. Kerjakan **CTIS-DEV-001 saja** untuk CTIS Hub berdasarkan `PRD_FINAL.md`, `DECISIONS.md`, `FIRST_CODING_TASK.md`, dan `UI_DESIGN_SYSTEM.md`. Buat Next.js App Router + TypeScript strict + Tailwind dengan tema dark soft pastel cosmic dan background pixel grid, struktur folder modular, PostgreSQL development melalui Compose private-local, Prisma client baseline tanpa enum progress, `/api/health` non-sensitif, npm scripts lint/typecheck/test/build, `.env.example`, `.gitignore`, README dan minimal unit test. Jangan bangun fitur stakeholder, NDA, kas, whitelist, atau Grafana sekarang. Jangan membuat fake auth yang bisa lolos produksi. Gunakan data sintetik. Kirim: daftar file, diff/kode, perintah setup, hasil test nyata/NOT RUN, dan kendala. Jika output melebihi satu pesan, bagikan per file/patch tanpa menghilangkan kode.

## Sesudah tiket pertama lulus

**Paralel aman:** AI Frontend menyusun komponen `AppShell`/DataTable dari mock data; AI Architect menyiapkan model workflow versioned & skema domain; AI Security menyiapkan rancangan RBAC + threat model; AI Ops menyiapkan deployment VM/backup. **Hanya integrator** yang menggabungkan perubahan shared schema, API contract, auth dan global design tokens.

## Catatan revisi PRD V1.2 untuk developer

CTIS-DEV-001 **tetap tugas coding pertama**, tidak berubah scope. Siapkan struktur `src/config/navigation.ts` untuk registry, tetapi jangan implementasi OpenCTI/MISP/Telegram/Discord live dulu. Menu `Stakeholder` nantinya adalah **direct link** ke tabel `/stakeholders` (tanpa submenu); `Integrasi & Otomasi` akan berada di bawah Administrasi. Baca `STAKEHOLDER_TABLE_SPEC.md`, `EXTENSIBILITY_GUIDE.md`, `INTEGRATION_HUB.md` untuk tiket sesudah scaffold.
