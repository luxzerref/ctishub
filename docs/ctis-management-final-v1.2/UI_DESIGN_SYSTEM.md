# UI Design System — CTIS Cosmic Pixel

## 1. Prinsip visual

**Arah:** QUESTBOARD / MtPix-inspired retro pixel accents + information density dari dashboard cyber-ops, tetapi aplikasi harus terasa sebagai alat kerja formal, bukan permainan.

1. **Data first**: kontras tabel, anggaran, NDA, dan formulir lebih penting dari dekorasi.
2. **Cosmic pixel grid** hanya di background shell; panel isi hampir solid.
3. **Soft pastel** bukan neon menyala di semua tepi. Highlight maksimal 1–2 aksen per panel.
4. **Pixel accent** pada logo, artwork hero kecil, label terminal, empty state; ikon tindakan tetap konsisten modern.
5. **One-source UI components:** AI tidak boleh membuat lima versi kartu, tombol, atau dropdown berbeda.

## 2. Token CSS awal (harus lulus tes kontras)

```css
:root {
  --ctis-bg: #0b1021;           /* deep cosmic */
  --ctis-bg-grid: #24294a;      /* pixel grid, gunakan 5–7% opacity */
  --ctis-sidebar: #11152c;
  --ctis-surface: #171b35;
  --ctis-surface-alt: #202443;
  --ctis-border: #373b65;
  --ctis-text: #f1f0ff;
  --ctis-muted: #b9bdd7;
  --ctis-primary: #b8a7ff;      /* muted lavender */
  --ctis-primary-strong: #927ae8;
  --ctis-cyan: #8bd6e3;
  --ctis-mint: #b8dfad;
  --ctis-rose: #f1a6c7;
  --ctis-amber: #eed2a1;
  --ctis-danger: #f1a8b2;
  --ctis-radius: 12px;
  --ctis-card-radius: 14px;
  --ctis-space-unit: 4px;
}

/* Pixel grid hanya untuk canvas / background, bukan untuk table row */
.page-shell {
  background-color: var(--ctis-bg);
  background-image:
    linear-gradient(to right, rgba(158,149,232,.07) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(158,149,232,.07) 1px, transparent 1px),
    radial-gradient(circle at 70% 0%, rgba(144,99,211,.16), transparent 40%);
  background-size: 24px 24px, 24px 24px, 100% 100%;
}
```

Warna status `success/info/warning/error` harus punya label teks, bukan hanya hijau/biru/kuning/merah. Angka finansial memakai format lokal `id-ID`.

## 3. Tipografi
- Teks primer/form/tabel: Inter atau system sans yang berlisensi dan tersedia offline.
- Monospace terbatas untuk kode aset, nomor tiket, CIDR, field teknis, dan label kecil.
- Font pixel maksimal pada logo/headline pendek agar tidak mengganggu keterbacaan.
- Body 14–16px di desktop; tabel minimal 13–14px, ringkasan angka 28–36px; dukung zoom browser 200%.

## 4. Layout dan responsive
- Desktop sidebar 236–260px; collapse menjadi ikon di viewport sempit, drawer di mobile.
- Header sticky bila diperlukan; filter dashboard di satu bar yang jelas dan menampakkan chip filter aktif.
- Grid KPI: 4 kartu di desktop, 2 di tablet, 1 di ponsel.
- Dashboard dua kolom di desktop; menumpuk di mobile.
- Tabel besar desktop: sticky header, fixed identifier dan pemilihan kolom; mobile: pilih kolom kunci atau tampilan list card.
- Batasi maksimal 2 level menu dan gunakan breadcrumb. **Stakeholder adalah direct link** (tanpa submenu), detail stakeholder memakai tab; Administrasi > Integrasi & Otomasi menampung semua kartu connector.

## 5. Library komponen reusable
| Nama | Isi / variant | Ketentuan |
|---|---|---|
| `AppShell` | sidebar, topbar, global search, breadcrumbs | role-aware, mobile drawer |
| `PageHeader` | judul, deskripsi, primary action | konsisten seluruh modul |
| `MetricCard` | label, value, delta, tooltip, link drilldown | loading/skeleton dan last updated |
| `FilterBar` | stage_id dan workflow_version_id dinamis dari SOP, sektor, stakeholder, tahun, reset | URL/query-state dan keyboard accessible |
| `DataTable` | search, column chooser, sort, paging, export | server pagination & permissions |
| `StatusBadge` | stage/milestone/nda/whitelist/health | teks wajib, warna semantik |
| `DetailTabs` | profil/progress/NDA/Aset IP & Whitelist/feeds/CSIRT | url-based tab state |
| `IntegrationCard` | provider, mode, health, last sync, test, logs | admin only, error sanitized, no secrets |
| `ConnectorRunTable` | status job, count, retry, waktu sync | pagination, no payload mentah |
| `FeatureRegistry` | menu `link`/`group`/`hidden`, permission/flag | satu sumber & role-aware; reviewer approval |
| `AuditTimeline` | siapa, apa, kapan, bukti | sensitive values redacted |
| `FormField` | text/date/select/textarea/file | error message aksesibel |
| `FileUploader` | file drop/pick, scan status, klasifikasi | max size, extension allowlist |
| `ConfirmDialog` | alasan aksi sensitif | tidak memakai snackbar sebagai persetujuan |
| `ActivityCalendar` | month/week/list | timezone dan status kegiatan |
| `EmptyState` | pesan jelas, CTA | artwork pixel kecil opsional |
| `ErrorState` | retry, request ID | jangan bocorkan stack trace |

## 6. Dashboard widget detail
- **Filter**: Progress dinamis mengikuti `workflow_stages` SOP, Sektor, Stakeholder, Tahun Pengajuan/Implementasi, Reset; URL membawa `stage_id` dan `workflow_version_id`.
- **KPI**: total 136 pada screenshot adalah referensi saja; angka asli dari API. Jumlah dan label kartu progress **tidak tetap empat**: diturunkan dari workflow versi aktif, kategori unmapped ditunjukkan.
- **Grafik sektor**: horizontal, label jelas, scrollbar terkontrol jika sektor >12.
- **Grafik implementasi tahun**: berurutan kronologis (bukan urutan acak), perhatikan tahun belum diketahui.
- **Progress stakeholder**: pilih maksimum 5–10 kolom yang terlihat, cari dan pagination. Tabel Stakeholder dibuka langsung dari sidebar; klik nama membuka profil.
- **Aset IP & Whitelist**: tabel gabungan di tab profil saja, status whitelist dari API derived dan historinya dapat ditinjau.
- **Integrasi Hub**: submenu Administrasi, kartu provider OpenCTI/MISP/Telegram/Discord/Grafana, tampilkan state DISABLED/ERROR/READY dan last checked; test konektor harus role-gated.
- **Agenda**: tanggal, nama, stakeholder, lokasi/metode, personel, PIC, status.
- **Server/Grafana**: status panel terpisah dengan tanda `last checked`; jangan tampilkan `LIVE` jika data cache sudah lama.

## 7. States / affordances yang harus digarap
Loading/skeleton, empty, error+retry, no permission, saving, dirty form/unsaved changes, success toast, conflicting updates, duplicate stakeholder, NDA expired, whitelist pending, offline/stale health.

## 8. UI acceptance checklist
- [ ] Tidak ada informasi rahasia di breadcrumb, notification preview, atau global search untuk user tanpa izin.
- [ ] Kartu KPI berubah dari API, bukan JS hardcoded.
- [ ] Fokus keyboard terlihat; modal dapat ditutup tanpa kehilangan data.
- [ ] Filter terpilih tercermin di URL dan tombol Reset bekerja.
- [ ] Kontras diverifikasi pada teks utama, muted text, badge, tabel, chart.
- [ ] Halaman tetap terbaca pada layar 1366x768 dan mobile 390px.
- [ ] Animasi ringan, hormati `prefers-reduced-motion`, jangan pakai efek glow di text normal.
- [ ] Seluruh aset ilustrasi punya hak penggunaan jelas atau dibuat sendiri.

## 9. Keputusan 3C dan penanganan domain sensitif
- Semua layar Stakeholder/NDA/Whitelist/Keuangan/Grafana/Inventaris ditargetkan berfungsi pada satu V1, bukan showcase statis.
- Transaksi kas dan persetujuan memakai komponen yang memperlihatkan state, pemegang otoritas dan bukti, tanpa dekorasi yang menutupi angka.
- Server/Grafana menunjukkan `source`, `checked_at`, dan teks `STALE/UNKNOWN` secara eksplisit.

## 10. Dashboard Pastel Visual Language — standar untuk fitur baru (2026-11)

Dashboard Progress Implementasi menggunakan tampilan pastel berwarna per kategori
dengan ikon outline kecil, angka besar yang mudah dibaca, dan header berwarna
lembut. Acuan tampilannya adalah **kartu Stakeholder Aktif / Proses / Antrian
per Sektor** yang sudah disetujui secara visual. Ini **bukan** penggantian
tema cosmic/pixel di shell/login, melainkan standar visual **konten dashboard**.

### Token, semantik, dan font

- **Jangan membuat palet warna baru untuk setiap chart.** Gunakan sembilan
  kelas `dashboard-sector-tone-{government,energy,transport,finance,health,ict,food,defense,neutral}`
  yang mengisi token `--dashboard-sector-color` dan `--dashboard-sector-soft`.
  Dashboard CTIS dan grafik Tahun menggunakannya juga.
- Panel ringkasan menggunakan header pastel berdasarkan tone, border
  lembut, ikon outline dengan warna kategori, serta area metrik dengan
  nuansa pastel; bukan banner biru gelap atau neon tebal.
- Tipografi dashboard: `var(--sans)` (**Space Grotesk** dengan fallback system)
  untuk teks penjelasan, label grafik, filter, dan body; `var(--tech)`
  (**Chakra Petch**) untuk judul panel serta KPI besar; `var(--mono)`
  (**DM Mono**) untuk angka kecil, kode teknis, dan timestamp jika
  diperlukan. Semua menggunakan font yang sudah menjadi bagian sistem;
  **tidak perlu CDN/font/dependensi baru untuk fitur dashboard**.
- Warna tidak menjadi satu-satunya pembeda: ikon, nama kategori, dan
  angka selalu terlihat. Kategori tanpa data menggunakan label
  `Belum ditetapkan`; jangan memberi warna yang menyiratkan approval.
- Chart dan kartu harus mengikuti tema light/dark yang sudah ada serta
  preferensi `prefers-reduced-motion`, dengan fokus keyboard jelas.

### Reuse pada implementasi

| Kebutuhan | Sumber bersama |
| --- | --- |
| Pemetaan sektor IIV ke ikon / tone | `src/components/dashboard/dashboard-category-visual.ts`: `dashboardSectorIcons` dan `dashboardSectorVisual` |
| Pemetaan 13 Labeling CTIS ke ikon / tone | `dashboardCtisVisual` (kode label eksplisit, bukan inferensi dari Pembina Sektor) |
| Warna tahun konsisten di berbagai filter | `dashboardYearTone` |
| Header panel pastel berikon | `src/components/dashboard/dashboard-pastel-components.tsx`: `DashboardPastelPanelHeading` |
| Baris grafik horizontal dengan ikon, batang dan total | `DashboardPastelBar` |
| Definisi CSS dan responsivitas grafik | `src/app/globals.css`, blok `Dashboard pastel visual language V5` |

**Gunakan komponen bersama di atas sebelum membuat grafik baru.** Hindari
inline warna yang berbeda-beda, font baru, warna acak berdasarkan urutan
query, atau copy-paste lima implementasi chart bar yang identik.

### Cakupan awal dan aturan perubahan lanjutan

Tahap ini menyelaraskan **tiga grafik analitik terbaru** di Dashboard Progress:
`Stakeholder berdasarkan Labeling CTIS`, `Tahun Mulai Implementasi`,
dan `Capaian YYYY`. Panel status/sektor yang sudah diterima tetap
menjadi baseline; header navigasi, NDA, form, dan halaman admin tidak
direstyling massal tanpa pengujian per modul.

Untuk fitur berikutnya, wajib cek: izin akses tetap sama, angka berasal
dari API, identitas kategori konsisten, empty state jelas, tema
light/dark, tampilan 390px/1024px/desktop, tab/keyboard focus, dan
kontras teks dapat dibaca.

## 11. JUSTCTIS UI Design System V2 — tema form, tombol dan aksen menu (2026-11)

Mode **Light / Dark / Sistem** serta delapan pilihan **warna menu**
(Sage, Sky, Lavender, Rose, Peach, Mint, Teal, Indigo) adalah satu sistem
tema yang sama, bukan tema kedua. Preferensi browser menggunakan
`justctis.theme`, `justctis.accent`, dan `justctis.density`.
Skrip pra-hidrasi menerapkan `data-theme` yang sudah ter-resolve,
`data-theme-preference`, `data-accent`, dan `data-density` ke
`html` agar tidak ada kilatan tema yang salah saat memuat halaman.

### Aturan warna yang tidak boleh tertukar

- **Aksen pengguna (`--menu-accent`, `--menu-tint`):** navigasi/sidebar
  aktif, fokus keyboard, border input terpilih, pemisah seksi form,
  serta pratinjau pengaturan di topbar. Berubah sesuai kedelapan pilihan.
- **Warna semantik aksi (independen dari aksen menu):**
  Simpan/Tambah = mint, Lihat/Pratinjau/Unduh = sky,
  Edit/Update Massal (buka form) = lavender,
  Import = cyan lembut, Arsip = peach, Hapus = rose,
  Batal/Tutup = slate netral.
- **Jangan pernah mengubah tombol Hapus menjadi warna menu pengguna.**
  Pengguna memilih warna menu bukan memilih fungsi atau tingkat risiko.
- **Warna kategori grafik:** tetap mengacu pada token sembilan sektor
  yang sudah disepakati (lihat §10), tidak otomatis ikut warna menu.
- Semua warna tindakan memiliki variabel khusus untuk tema terang dan gelap,
  dengan teks, border, dan hover yang disetel ulang supaya tetap terbaca.

### Komponen bersama

Gunakan `src/components/ui/ctis-actions.tsx`:
- `CtisButton`: `intent` = `save | view | edit | import | archive | danger | neutral`,
  `icon`, `busy`, dan seluruh atribut tombol native. Default
  `type="button"`; pilih `type="submit"` secara eksplisit untuk form.
  `busy` menonaktifkan tombol agar tidak double submit.
- `CtisActionLink`: untuk tautan unduh API CSV/XLSX agar fitur
  unduh tetap native dan tidak terhalang navigasi client-side.
- `CtisFormSection`: judul seksi berikon dengan border aksen pengguna,
  tanpa mengubah `name` input ataupun `FormData`.

CSS-nya menggunakan variabel `--ctis-save-*`, `--ctis-edit-*`,
`--ctis-danger-*`, dan seterusnya pada
`src/app/globals.css`, blok
**JUSTCTIS UI Design System V2 — theme-aware form & action primitives**.

**Penerapan awal lintas modul:** tambah/edit Stakeholder, Import CSV/XLSX,
Update Massal XLSX, tambah/edit VM, tambah/edit Kegiatan, dan konfirmasi
tautkan ulang dokumen Nextcloud. Hanya presentasi yang berubah; permission,
validasi, nama field, transaksi data, dan fungsi hapus/arsip tidak berubah.
Form lain dapat dimigrasi bertahap menggunakan komponen yang sama, bukan
melalui override warna global yang berisiko.

### Acceptance untuk setiap modul

1. Uji Light, Dark, dan Sistem untuk semua delapan pilihan aksen: teks dan border jelas.
2. Menu, fokus tombol, dan input mengikuti warna aksen; Save/Delete
   mempertahankan warna fungsi masing-masing.
3. Label, input, error, loading/saving, fokus keyboard dan disabled state
   terlihat jelas pada desktop 1440px dan mobile 390px.
4. Pengaturan tetap bertahan setelah refresh halaman; tidak memindahkan
   preference ke database, tidak membuat pengaturan per modul yang berbeda.
5. Tidak ada perubahan endpoint, payload, atau akses pengguna karena UI.
6. Ikon selalu ditemani teks untuk tindakan berisiko; pencapaian WCAG
   tidak boleh diasumsikan tanpa pengujian visual/kontras pada browser nyata.

## 12. UI V2.1 — pengaturan sistem, kepadatan, dan rollout lintas modul (2026-11)

### Pengaturan yang tersedia

Menu roda gigi pada topbar sekarang memuat:
- **Mode Terang/Gelap/Sistem:** pada Sistem, `prefers-color-scheme`
  perangkat menentukan mode efektif, dan perubahan OS saat aplikasi
  terbuka ikut diperbarui tanpa reload.
- **Delapan aksen pastel:** Sage, Sky, Lavender, Rose, Peach, Mint, Teal,
  Indigo. Ini mengubah menu aktif dan fokus, **bukan** status stakeholder
  atau warna berbahaya/aman dari suatu tindakan.
- **Kepadatan Ringkas/Normal/Lapang:** mengubah tinggi input, baris tabel,
  sidebar, form, dan tombol utama dalam workspace. Mobile tetap menjaga
  tinggi sentuh yang layak; grafik dan data tidak dihitung ulang.
- **Reset tampilan:** menghapus ketiga nilai penyimpanan tampilan dan
  kembali ke bawaan Light/Sage/Normal. Tidak menghapus data akun.

### Arsitektur implementasi

`src/components/theme/appearance-preferences.ts` adalah kontrak tunggal
untuk mode, aksen, kepadatan, validasi, dan nilai bawaan. Komponen
`ThemeControls` menerapkan atribut `data-theme`, `data-accent`,
`data-theme-preference`, dan `data-density`. Skrip awal pada
`src/app/layout.tsx` membaca *key* yang sama sebelum browser merender
halaman supaya warna tidak berkedip saat refresh. Listener
`prefers-color-scheme` dan `storage` menjaga pilihan sistem serta
tab browser lain tetap selaras.

**Penyimpanan masih per browser, bukan sinkron lintas perangkat/akun.**
Penyimpanan server per akun memerlukan desain penyimpanan/otorisasi dan
migrasi tersendiri; tidak ditambahkan diam-diam ke database operasional.

### Cakupan rollout lanjutan

Komponen `CtisButton` dan `CtisFormSection` sekarang juga digunakan
untuk form **Master Data Sektor**, **Pilihan Formulir**, **Upload Dokumen**,
dan **Edit Metadata Nextcloud**. Handler POST/PATCH, audit, WebDAV,
validasi, dan izin akses tidak berubah. CSS `UI V2.1` memberi fokus
aksen dan border pastel tanpa mewarnai ulang notifikasi/status domain.

Sebagai pedoman, saat menambah modul:
1. Gunakan komponen semantik dan warna tindakan yang stabil; jangan
   mengandalkan warna menu untuk menyampaikan status.
2. Periksa responsivitas pada ukuran 390/768/1024/1440px, label panjang,
   mode gelap, fokus keyboard, dan browser dengan preferensi reduce motion.
3. Jaga kontrol format/form native (`type=submit`, file picker, date picker)
   dan seluruh atribut `name`, `required`, serta logika pengiriman.
4. Uji hasilnya dengan `npm run typecheck && npm test && npm run build`
   sebelum restart QA, lalu lakukan pemeriksaan visual langsung.


## 13. Perbaikan Light Mode dan mobile lintas modul — UI V2.2 (2026-11)

**Baseline kualitas:** Mode Terang bukan sekadar mengganti background halaman.
Seluruh form, kartu informasi, label, pesan kesalahan, dan tombol harus
memakai token tema; komponen gelap warisan tidak boleh menyisipkan
`rgba(10,13,32,...)` atau teks hampir putih ke panel terang.

### Bug yang diperbaiki dari screenshot QA

- Profil Stakeholder, tab **NDA & Persetujuan**: form
  `stakeholder-related-form ctis-inline-form` dan record card memakai
  `--panel`, `--panel2`, `--edge`, `--ink`, `--secondary`,
  `--menu-accent`, serta `CtisButton` intent save. Nama field,
  tanggal, catatan, dan `FormData` tidak berubah.
- Master Data Sektor/Pilihan Formulir: tombol inline tidak lagi memakai
  hijau sebagai warna baku semua tindakan. Gunakan `CtisButton`
  intent edit/archive/save/danger dengan teks dan ikon; tombol Hapus
  yang disabled tetap terlihat sebagai **aksi destruktif tidak tersedia**.
- Pada viewport utama <=1100px, tabel daftar Stakeholder, Dokumen dan
  Master Data menjadi kartu `ctis-mobile-card-table` dengan
  `data-label` yang sesuai kolom. Informasi dan tindakan yang sebelumnya
  terpotong oleh lebar tabel tetap dapat dibaca tanpa menggulir seluruh
  halaman secara horizontal. Tampilan desktop besar tetap tabel.
- Pusat Dokumen: navigasi pohon folder desktop tetap dipertahankan;
  pada ruang terbatas gunakan `documents-mobile-folder-select`
  dengan pilihan berkelompok tanpa mengubah kunci folder/backend.
- Kalender: scroll horizontal hanya di `activity-calendar-scroll`
  dengan petunjuk terlihat; grid 7 hari dan tombol Bulan/Minggu tetap
  berfungsi, tanpa memotong header atau mengubah data kegiatan.
- Warna teks pada hover folder, pesan error dokumen, dan event kalender
  kembali memakai token kontras Light/Dark.

### Aturan komponen baru

1. Hindari CSS warna hardcoded dark-only di komponen yang tampil
   pada mode terang. Definisikan warna teks, permukaan, hover, border
   dan fokus dengan token kedua tema.
2. Komponen dengan tabel padat harus punya strategi mobile, baik kartu
   berlabel maupun scroll **di dalam panel** dengan affordance yang jelas;
   jangan memperlebar `body` untuk menampung tabel.
3. Pada mobile, tindakan berisiko tetap menampilkan teks, ikon, dan
   status disabled; jangan hanya mengandalkan warna.
4. Jangan mengubah nilai data, hak akses, unggah/arsip, atau perilaku
   kalender demi menyelesaikan layout.
5. Jalankan tes regresi `ui-light-mobile-regressions`, typecheck,
   seluruh tes unit, build, dan QA visual di browser nyata pada
   lebar 390/768/980/1100/1440 piksel serta Light/Dark.
