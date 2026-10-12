# Information Architecture & User Flows

## 1. Sitemap sidebar (8 menu utama, **Stakeholder direct link**)

```text
01  DASHBOARD                  /dashboard             [GROUP]
    - Ringkasan CTIS           /dashboard
    - Statistik Stakeholder    /dashboard/stakeholders
    - Progress CTIS            /dashboard/progress
    - Agenda Mendatang         /dashboard/agenda

02  STAKEHOLDER                /stakeholders          [DIRECT LINK, NO SUBMENU]
    (Klik satu nama/baris di TABEL -> /stakeholders/{id}; semua data di TABS profil)

03  KEGIATAN & TIM             /activities             [GROUP]
    - Rencana Kegiatan         /activities
    - Kalender                 /activities/calendar
    - Penugasan Tim            /tasks
    - Realisasi Kegiatan       /activities/outcomes

04  DOKUMEN & NDA              /documents              [GROUP]
    - Register NDA             /documents/nda
    - Persuratan               /documents/correspondence
    - Arsip Dokumen Kerja      /documents
    - Masa Berlaku             /documents/expirations

05  KEUANGAN & DINAS           /finance                [GROUP]
    - RAB                      /finance/budgets
    - Pengajuan/Persetujuan    /finance/approvals
    - Realisasi & Kas          /finance/ledger
    - Perjalanan Dinas / SPJ   /finance/travel

06  ASET & INFRASTRUKTUR       /infrastructure         [GROUP]
    - Inventaris Aset CTIS     /infrastructure/assets
    - Server & Layanan         /infrastructure/services
    - Monitoring Grafana       /infrastructure/monitoring
    - Pemeliharaan             /infrastructure/maintenance

07  PELAPORAN                  /reports                [GROUP]
    - Rekap Stakeholder        /reports/stakeholders
    - Laporan Kegiatan         /reports/activities
    - Rekap Keuangan           /reports/finance
    - Ekspor                   /reports/exports

08  ADMINISTRASI               /admin                  [GROUP]
    - Pengguna & Hak Akses     /admin/users
    - Master Data & SOP        /admin/reference-data
    - Template Dokumen         /admin/document-templates
    - Integrasi & Otomasi      /admin/integrations
       [Kartu provider: OpenCTI, MISP, Telegram, Discord, Grafana, plus lainnya]
    - Audit Log                /admin/audit
```

**Aturan menu:** `Stakeholder` tampil sebagai **satu direct link, tidak bisa di-collapse**. Kelompok lain collapsible; submenu `Integrasi & Otomasi` berada di Administrasi. Semua item tunduk hak akses; URL/API diverifikasi server-side. Tidak membuat 30 menu terpisah. Lihat `EXTENSIBILITY_GUIDE.md`.

## 2. Halaman stakeholder terpusat

Route detail: `/stakeholders/[id]`.

Tab: `Profil` | `Progress` | `NDA & Persuratan` | **`Aset IP & Whitelist`** | `Feeds/Laporan` | `CSIRT` | `Kegiatan` | `Riwayat`. Ini **tabs**, bukan submenu sidebar.

- **Profil:** nama, kode unik, sektor utama, status, PIC, tahun pengajuan/implementasi, ringkasan kontak.
- **Progress:** stage terkini, checklist milestone, tanggal perubahan, catatan & histori.
- **NDA & Surat:** daftar relasi, status berlaku, unduhan berizin; tautan ke register global.
- **Feeds:** jenis, periode, terima/validasi, referensi OpenCTI/CTIS.
- **Aset IP & Whitelist:** satu tabel IPv4/IPv6/CIDR, fungsi aset, verifikasi, status whitelist, valid until, riwayat permohonan/persetujuan/penerapan; backend masih memisahkan data aset dan decision history demi audit; dibatasi role.
- **CSIRT:** profil unit, status, kontak koordinasi; verifikasi terakhir.
- **Riwayat:** timeline update + kegiatan + audit (disaring sesuai izin).

Halaman tabel `/stakeholders` adalah **entry-point tunggal** dari sidebar dan menampilkan pilihan kolom dan penyimpanan preferensi tampilan; klik stakeholder menuju `/stakeholders/[id]`; kolom 'Nomor' adalah angka urut dalam hasil/filter, sedangkan `stakeholder_code` adalah identitas stabil dan tidak berubah saat sortir.

## 3. Dashboard berangkat dari screenshot pengguna

Desktop composition (bukan screenshot tiruan literal):

```text
┌────────────────────────────────────────────────────────────────┐
│ CTIS DASHBOARD    Last updated     [Profil] [Pemberitahuan]     │
├────────────────────────────────────────────────────────────────┤
│ [Progress ▼]       [Sektor ▼]       [Stakeholder ▼] [Reset]    │
├─────────────────────────────┬──────────────────────────────────┤
│ Total stakeholder           │  Jumlah stakeholder per sektor   │
│ [Total]                     │  Horizontal bar chart           │
│ Kartu stage DINAMIS dari   │                                  │
│ versi SOP yang aktif        │                                  │
├─────────────────────────────┼──────────────────────────────────┤
│ Capaian per tahun           │  Progress Stakeholder (tabel)    │
│ Vertical bar / timeline     │                                  │
├─────────────────────────────┴──────────────────────────────────┤
│ Jadwal Kegiatan Tim CTIS [Bulan/Minggu/List]                    │
└────────────────────────────────────────────────────────────────┘
```

Tambahan opsional: kartu `NDA berakhir`, `Kegiatan 7 hari`, `Tugas overdue`, `Server health (stale-aware)` **tanpa** memenuhi semua ruang dengan dekorasi.

### Aturan filter
- `stage_id` + `workflow_version_id`, `sector_id`, `stakeholder_id`, `year_implemented` adalah query state global dan dapat direfleksikan di URL agar tautan dapat dibagikan internal.
- Reset mengembalikan filter ke seluruh data yang berhak dilihat pengguna.
- Perubahan filter memperbarui KPI, grafik, dan daftar stakeholder. Agenda kegiatan dapat mengikuti filter stakeholder, dengan label eksplisit jika filter tahun berbeda.
- Klik bar chart harus memfilter daftar stakeholder; perlihatkan indikator filter yang aktif.
- Tampilkan empty state, loading state, error state, dan data freshness per widget.
- `COUNT(*)` dihitung dari stakeholder unik nonarsip dalam scope akses, bukan banyaknya baris NDA/feeds.
- Data screenshot: angka `136` dan distribusi sektor/status hanya *contoh hasil lama*, bukan data mock produksi yang dikunci.

## 4. User flows prioritas

### UF-01 — Onboarding stakeholder
`Login → Stakeholder (tabel langsung) → Tambah → Validasi duplikat → Pilih sektor/PIC → Simpan → Instance workflow versi SOP → Transition sah + bukti → Audit → Dashboard terbarui`.

### UF-02 — Registrasi NDA
`Detail stakeholder → tab NDA → Tambah NDA → Upload berizin → Reviewer → Tanggal efektif/akhir → Status → Reminder`.

### UF-03 — Kegiatan
`Kegiatan → Buat rencana → Pilih stakeholder/anggota → Jadwalkan → Persetujuan jika wajib → Kalender → Eksekusi → Catat hasil/notula → Tutup`.

### UF-04 — Whitelist (nonotomatis)
`Detail stakeholder → tab Aset IP & Whitelist → IP terverifikasi → Ajukan whitelist → Review → Approve/Reject → Ops manual → Catat hasil/bukti → Kedaluwarsa/Revoke`.

### UF-05 — Infrastruktur
`Aset CTIS → Server/layanan → Status yang diambil backend → Klik "Buka Grafana" via SSO/private network`.

### UF-06 — RAB/Perjalanan dinas (wajib V1)
`Kegiatan → RAB → Ajukan → Persetujuan sesuai kewenangan → Realisasi → Bukti → SPJ → Rekonsiliasi`.

## 4A. Integration Hub (Administrasi)

`Administrasi → Integrasi & Otomasi → Konektor OpenCTI/MISP/Telegram/Discord/Grafana`. Kartu menampilkan status dan health yang di-sanitize, test berizin, jadwal sinkronisasi, data sharing policy, job logs dan activation gate. Metadata CTI ditempel ke tab Feeds stakeholder; **tidak membuat submenu OpenCTI/MISP di Stakeholder**. Kebutuhan tambahan dirinci di `INTEGRATION_HUB.md`.

## 5. Adaptasi visual QUESTBOARD → CTIS
- **Sidebar**: violet gelap, menu white/off-white, selected lavender, ikon modern dengan sentuhan pixel; Stakeholder direct link, lainnya collapsible sesuai grouping.
- **Canvas**: pixel grid background sangat halus di area luar kartu, tidak mengurangi keterbacaan.
- **Tabel**: layout rapih, zebra row halus, header sticky, filter ringkas; bukan kartu dengan neon di setiap kolom.
- **Grafik**: biru-lavender-cyan berbeda jelas; label angka dan satuan, drilldown mudah.
- **Ilustrasi cosmic**: hanya banner/header atau empty state, tidak memenuhi panel monitoring atau keuangan.
- **Mobile**: sidebar menjadi drawer; tabel kartu/kolom prioritas, filter di sheet, chart bisa scroll horizontal.

## 6. Halaman pertama untuk checkpoint teknis (bukan batas scope V1)
1. `/login` melalui IdP privat.
2. `/dashboard` dengan filter dan data real.
3. `/stakeholders` dengan list/add/edit/import.
4. `/stakeholders/[id]` + tab Profil/Progress/Riwayat pada gate integrasi awal; NDA, Aset IP & Whitelist, feeds, CSIRT dan seluruh tab lainnya **wajib** tuntas sebelum V1.
5. `/activities` dan `/activities/calendar`.
6. `/admin/reference-data`, `/admin/users`, `/admin/audit`, `/admin/integrations` (hanya role sah).

## 7. Navigation & accessibility acceptance
- Breadcrumb konsisten; semua aksi penting tampak dan punya feedback.
- Tabel server-side pagination minimal menangani ribuan record tanpa bergantung render seluruh dataset.
- `Esc` menutup dialog, fokus kembali ke trigger, semua filter berlabel.
- Status tidak hanya dipaparkan dengan warna; gunakan teks dan/atau ikon.
- Pencarian global tidak boleh memunculkan dokumen atau IP yang tidak diizinkan.


## 8. Aturan khusus keputusan 1C/2A/3C

- Semua 8 kelompok dan submodul wajib berfungsi di target **V1 lengkap**; tabel ini bukan menu untuk V2.
- UI progress mengonsumsi `workflow_stages` dan `workflow_versions` dari API, bukan membuat 4 kolom stage tetap. Dashboard dengan progress SOP resmi belum bisa sign-off tanpa `SOP-001`.
- Semua deep-link Grafana dan endpoint health berada pada jaringan/VM privat. Tidak ada iframe publik, token browser, atau status realtime palsu.
- Pekerjaan awal boleh membangun scaffold dan UI mock; fitur keuangan/NDA/IP/Grafana tidak boleh masuk produksi tanpa izin data dan SOP terkait.
