# CTIS Hub — Spesifikasi Menu Stakeholder V1.2

**Status:** koreksi product owner diterima 9 Oktober 2026. **Kunci:** sidebar `Stakeholder` adalah SATU item navigasi **langsung ke tabel** `/stakeholders`, **tanpa submenu**. Klik baris/nama membuka `/stakeholders/[id]`.

## 1. Navigasi dan UX

```text
Sidebar
  Dashboard                 (kelompok)
  Stakeholder               -> /stakeholders  (DIRECT LINK, tanpa submenu)
  Kegiatan & Tim            (kelompok)
  Dokumen & NDA             (kelompok)
  Keuangan & Dinas          (kelompok)
  Aset & Infrastruktur      (kelompok)
  Pelaporan                 (kelompok)
  Administrasi              (kelompok, submenu Integrasi & Otomasi)

/stakeholders [Tabel]
   |  klik nama/baris atau tombol Profil
   v
/stakeholders/{id} [Halaman Profil]
   |-- Profil
   |-- Progress
   |-- NDA & Persuratan
   |-- Aset IP & Whitelist          <- SATU TAB, SATU TABEL PENGGUNA
   |-- Feeds/Laporan
   |-- CSIRT
   |-- Kegiatan
   '-- Riwayat
```

Tidak ada route navigasi terpisah untuk sidebar `Aset IP Stakeholder`, `Whitelist`, `CSIRT Stakeholder`, atau `Feeds`. Data-domain/API tetap modular; bila membutuhkan daftar lintas stakeholder di masa depan, dapat dibuat laporan/filter global di `Pelaporan` tanpa mengubah alur utama.

## 2. Tabel stakeholder utama

**Kolom tersedia (dapat dikonfigurasi):**

| Kolom | Sumber dan catatan |
|---|---|
| Nomor | Nomor urut tampilan sesuai page/sort; bukan primary key |
| Stakeholder | Nama; link ke `/stakeholders/{id}`; kode unik internal |
| Progress | Current stage berdasarkan workflow SOP/versioned; tidak hardcode |
| Sektor | Sektor utama; relasi ke master data |
| Tahun Pengajuan | Dari tanggal pengajuan yang tervalidasi |
| Tahun Implementasi | Dari tanggal implementasi sah, atau kosong |
| Jangka Waktu NDA | Ringkasan efektif–berakhir atau durasi; `-` jika tidak ada; dipilih NDA aktif sesuai aturan bisnis |
| Laporan (Feeds) | Ringkasan frekuensi/status feeds; agregasi per stakeholder |
| Keterangan Progress | Ringkasan latest note (dipotong), lengkap di tab Progress |
| Nomor NDA | Nomor NDA yang dipilih sebagai ringkasan; link tab NDA; mungkin lebih dari satu NDA |
| Checklist Whitelist | Computed summary dari tabel IP + approval, bukan boolean terpisah |
| CSIRT | Ringkasan status/identitas CSIRT dari entitas terkait |
| PIC | PIC utama internal |
| Aksi | Lihat Profil, Edit, Arsip sesuai permission |

**Default kolom disarankan:** Nomor, Stakeholder, Progress, Sektor, Tahun Pengajuan, Tahun Implementasi, NDA, Whitelist, PIC, Aksi. Kolom panjang dapat disembunyikan menggunakan `Kolom ▼`; pilihan pengguna boleh disimpan lokal/profil. Backend selalu mendefinisikan permission per field, bukan mengandalkan disembunyikan oleh frontend.

**Kontrol tabel:** pencarian nama/kode, filter sektor/progress/tahun/PIC/NDA/whitelist; reset filter; sorting allowlist; server-side pagination; mode compact; ekspor data sesuai izin; import dari file dengan dry-run. Klik nama/baris memuat profil; tombol edit/aksi pada baris tidak memicu navigasi ganda. Pada mobile: kolom inti sebagai cards/detail drawer, bukan horizontal scroll tak terbatas.

## 3. Halaman profil stakeholder

Header: nama, kode, sektor, stage SOP, PIC, tindakan sesuai izin. Tab adalah **bagian dari satu halaman profil**, bukan submenu sidebar.

- **Profil:** identitas, alamat/kontak, PIC, sektor, tahun pengajuan/implementasi.
- **Progress:** stage saat ini, milestone, timeline peralihan, evidence dan penanggung jawab, berdasarkan SOP yang disetujui.
- **NDA & Persuratan:** daftar dokumen legal/surat yang berhubungan, status/expired, akses unduh terkontrol.
- **Aset IP & Whitelist:** SATU tabel IP/CIDR dengan status whitelist dan riwayat approval tiap IP.
- **Feeds/Laporan:** metadata laporan, frekuensi, status validasi, referensi OpenCTI/MISP yang sesuai.
- **CSIRT:** unit CSIRT, kontak koordinasi, status/verifikasi.
- **Kegiatan:** agenda, tugas, notula dan hasil terkait.
- **Riwayat:** aktivitas dan perubahan yang boleh dilihat pengguna; audit security yang lebih sensitif tetap di admin.

## 4. Tabel Aset IP & Whitelist, satu tampilan

| Kolom | Arti |
|---|---|
| Alamat IP/CIDR | Validasi IPv4/IPv6/CIDR; masking menurut permission |
| Nama/Fungsi Aset | Label atau layanan milik stakeholder |
| Lingkungan | Jika ada: production, UAT, atau lingkungan khusus |
| Verifikasi Kepemilikan | Validasi kepemilikan/scope sebelum whitelist |
| Status Whitelist | **Computed** dari record permohonan/approval/penerapan terkait |
| Berlaku Sampai | Dari record keputusan terbaru yang sah |
| PIC/Reviewer | Pencatat dan pemeriksa sesuai role |
| Bukti/Keterangan | Bukti dan alasan, ditampilkan menurut klasifikasi |
| Aksi | Tambah IP, permohonan whitelist, perbarui, riwayat, cabut (berizin) |

**Model penyimpanan:** `stakeholder_ip_assets` untuk alamat/aset; `whitelist_requests`, `whitelist_decisions`, dan `whitelist_executions` atau riwayat sejenis sebagai relasi 1:N terhadap IP. UI tetap satu tabel. Jangan memakai satu boolean `is_whitelisted` sebagai satu-satunya bukti karena memutus histori permohonan/perpanjangan/revoke. Pengubahan firewall **tidak otomatis** pada V1 kecuali disahkan melalui keputusan keamanan terpisah.

## 5. API yang dibutuhkan

`GET /api/v1/stakeholders` paginated + optional field summary; `GET /api/v1/stakeholders/{id}`; `GET /api/v1/stakeholders/{id}/ip-assets`; `POST /api/v1/stakeholders/{id}/ip-assets` bila role sah; `GET /api/v1/stakeholders/{id}/feeds`; `GET /api/v1/stakeholders/{id}/external-links`. Registry lama `/stakeholder-ip-assets` & `/whitelist-requests` bisa tetap ada sebagai domain API tetapi **bukan route halaman/menu**. Gunakan HTTP error seragam dan kontrak OpenAPI.

**Data derived:** `whitelist_summary`, `nda_summary`, `feed_summary`, `csirt_summary` dihitung dari data relasional yang sah dalam scope akses user. Setiap dashboard dan tabel harus menggunakan definisi metrik yang sama.

## 6. Acceptance criteria (UAT)

1. Sidebar `Stakeholder` satu klik → `/stakeholders` tanpa expanding submenu.
2. Klik nama stakeholder → profil UUID tepat; URL bisa dibagikan ke pemegang izin.
3. Tab `Aset IP & Whitelist` menampilkan satu tabel IP dengan status whitelist per IP; tanpa data ganda.
4. Tambah IP tidak otomatis menyetujui whitelist; penolakan/expiry/revoke tidak menghapus histori.
5. User tanpa hak akses IP tidak dapat membaca field IP dari response API, ekspor, maupun URL langsung.
6. Pagination, sorting, filter, CSV import dan ekspor tidak mencampurkan data stakeholder di luar scope.
7. Dashboard dan tabel sama-sama menghitung stakeholder unik; NDA/feeds/IP 1:N tidak menyebabkan penggandaan count.

## 7. Batas bisnis yang masih terbuka

Nama dan transisi stage progress menunggu SOP-001, izin akses IP/NDA menunggu SEC-001, status teknis whitelist/mekanisme approval perlu persetujuan operasi terkait. Contoh label status pada dokumentasi bukan ketetapan SOP.
