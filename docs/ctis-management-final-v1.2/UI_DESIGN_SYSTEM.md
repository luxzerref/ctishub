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
