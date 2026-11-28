# QA — JUSTCTIS UI Design System V2 (tema, aksen menu, dan form)

## Tujuan
Menjaga karakter pastel yang disukai pada Dashboard Progress dan menerapkannya
**bertahap** ke halaman form serta tombol di modul lain, sambil memperluas
pengaturan **Light/Dark/Sistem** dan delapan aksen menu dalam sistem yang sama.

**Pengaturan tetap melalui ikon roda gigi di topbar**:
- Mode: Light, Dark, Sistem (mengikuti pengaturan perangkat).
- Warna menu: Sage, Sky, Lavender, Rose, Peach, Mint, Teal, Indigo.
- Kepadatan: Ringkas, Normal, Lapang; tombol Reset Tampilan.
- Disimpan di browser sebagai `justctis.theme`, `justctis.accent`,
  dan `justctis.density`. Tidak ada pengaturan baru pada database
  dan tidak ada migrasi. Nilai sebelumnya tetap kompatibel.

## Aturan visual
- Aksen menu terpilih hanya menentukan highlight sidebar, navigasi aktif,
  border/fokus input, fokus tombol, dan pemisah seksi form.
- Aksi memiliki warna tetap yang bermakna, pada **kedua mode tema**:
  Simpan/Tambah = mint; Lihat/Unduh/Pratinjau = sky;
  Edit = lavender; Import = cyan; Arsip = peach; Hapus = rose;
  Batal = slate. Menu berwarna "Rose" **tidak** mengubah aksi Hapus
  menjadi warna lain.
- Gunakan `CtisButton`, `CtisActionLink`, dan `CtisFormSection`
  dari `src/components/ui/ctis-actions.tsx` untuk interaksi baru.
- Tombol punya `busy` untuk disable ganda + spinner dan memakai native
  `type=button` secara default. Submit harus eksplisit `type=submit`.
- Header form, label, input, pesan error dan tombol footer menggunakan
  token `--panel`, `--ink`, `--secondary`, `--edge` dan
  `--menu-accent` sehingga tetap terbaca di Light/Dark.
- Font yang sama dengan sistem: Space Grotesk untuk label & tombol,
  Chakra Petch untuk judul. Tidak ada CDN/dependensi/font baru.

## Modul yang telah disesuaikan
1. **Stakeholder**: toolbar tambah/import/update massal, form tambah/edit.
2. **Import CSV/XLSX** dan **Update Massal XLSX**: tombol pratinjau,
   konfirmasi dan unduh template.
3. **Inventaris VM**: form tambah/edit VM.
4. **Kegiatan**: form tambah/edit dan tombol tambah pada daftar.
5. **Dokumen**: tombol Tutup dan Tautkan Ulang referensi Nextcloud.
6. **Pengaturan tema topbar**: pratinjau mode sistem, delapan warna aksen,
   tiga kepadatan, dan reset tampilan.
7. **Master Data**: tambah/edit Sektor serta Pilihan Formulir.
8. **Dokumen Nextcloud**: upload dokumen dan edit metadata/relasi.

Dashboard dan panel status yang sudah diterima tidak dirombak; admin
master data, NDA, dan halaman selain modul di atas tidak direstyle
secara penuh pada perubahan ini. Token/form primitives siap dipakai
untuk rollout lanjutan sesudah QA.

## Perilaku yang tidak boleh berubah
- Hak akses, endpoint API, audit log, storage, data stakeholder, klasifikasi
  Pembina/Labeling, jadwal kegiatan, dan relasi dokumen.
- Download file XLSX/CSV tetap melalui tautan native.
- Form submit tetap memanggil handler yang lama, ada proteksi disabled
  saat menyimpan. Aksi Hapus tidak diubah.
- Sidebar mobile, focus trap dan keyboard navigation lama tetap aktif.

## Deployment QA
Tidak ada migrasi database tambahan.

```bash
cd ~/ctishub-masterdata-qa
git status --short
git pull --ff-only origin feat/stakeholder-profile-v2
npm run typecheck && npm test && npm run build
systemctl --user restart ctis-masterdata-qa
```

Jika salah satu pemeriksaan gagal, hentikan dan jangan restart.

## Pemeriksaan manual (desktop + mobile)
1. Buka pengaturan tema, pilih Light, Dark dan Sistem. Untuk masing-masing,
   pilih kedelapan warna menu dan periksa sidebar/menu serta fokus input.
   Ubah pengaturan tema OS saat Sistem dipilih; tampilan harus ikut berubah.
   Tombol Simpan/Hapus tidak berubah makna.
2. Buka Stakeholder > Tambah/Edit: header, seksi, label, input,
   opsi Pembina, Labeling CTIS, Tahun/Tanggal dan pesan error terbaca.
3. Buka Import dan Update Massal: file pilih, unduh template, pratinjau,
   tombol disabled sampai syarat terpenuhi, konfirmasi tetap sama.
4. Buka Inventaris VM > Tambah/Edit dan Kegiatan > Tambah/Edit:
   field label, pengaturan tanggal, footer Simpan/Batal menyesuaikan tema.
5. Buka dialog Tautkan Ulang dokumen: validasi identitas Nextcloud,
   checkbox verifikasi dan tombol aksi tetap mengikuti permission.
6. Periksa narrow viewport 390px, 768px dan desktop 1440px. Tombol
   harus bisa wrap; icon tidak terpotong.
7. Gunakan keyboard (Tab/Enter/Escape), cek fokus beraksen serta
   aria-busy pada tombol menyimpan, dan `prefers-reduced-motion`.
8. Uji Ringkas, Normal dan Lapang pada form, baris tabel, dan menu.
   Refresh halaman: mode, aksen, dan kepadatan harus tetap.
   Gunakan Reset Tampilan dan pastikan ketiganya kembali ke nilai bawaan.
   Periksa kontras disabled, error, dan tooltip pada Light/Dark.
   Pengujian WCAG formal belum dilakukan.
9. Pengaturan tetap lokal di browser ini. Uji dalam dua tab (storage
   event), tetapi jangan menganggapnya sudah sinkron lintas perangkat.


## Koreksi UI V2.2 — audit screenshot Light Mode & mobile (28 Nov 2026)

Rilis ini memperbaiki *regresi visual*, bukan schema atau perhitungan bisnis.

- **Profil Stakeholder → NDA & Persetujuan:** form metadata
  `stakeholder-related-form` dulu memakai latar dark-only `rgba(...)`,
  judul berwarna lavender muda, dan tombol Simpan gaya lama.
  Diubah ke panel pastel dengan token `--panel`, `--ink`,
  `--secondary`, `--edge`, `--menu-accent`, input/form responsif,
  dan `CtisButton` semantik. Kartu riwayat NDA juga memakai token Light/Dark.
  Ini berlaku pula untuk form relasi lain yang memakai `MutationForm`
  tanpa mengubah `FormData` dan endpoint.
- **Master Data → Sektor / Pilihan Formulir:** Edit = lavender,
  Aktifkan = mint, Nonaktifkan = peach, Hapus = rose (termasuk keadaan
  disabled) tanpa memakai aksen menu sebagai warna aksi. Panel form
  dan metadata tetap sama.
- **Pusat Dokumen:** pada layar sempit, daftar folder vertikal diganti
  dengan pilihan folder `select` ber-`optgroup` yang mengirim nilai
  `folder.key` sama. Tabel file memakai kartu berlabel agar nama/aksi
  tidak terpotong, tanpa menghilangkan status atau tautan Lihat.
- **Daftar Stakeholder dan tabel Master Data:** saat viewport
  maksimal 1100px, baris menjadi kartu dengan label nama field,
  sementara mode desktop tetap tabel. Semua kolom yang ditampilkan
  tetap ada, tombol aksi bisa diakses tanpa scroll horizontal,
  dan urutan/pagination/filter tetap mengikuti kode lama.
- **Kalender:** grid tujuh kolom berada dalam daerah scroll horizontal
  terfokus dan memperlihatkan petunjuk menggeser hari. Judul
  bulan/minggu dan tombol navigasi tetap; tidak mengubah penyimpanan kegiatan.
- **Light Mode umum:** pesan error dokumen, event kalender dan
  hover folder telah memakai token teks/background per tema sehingga
  tidak muncul teks hampir putih di atas panel pucat.

### QA minimum sebelum restart

```bash
cd ~/ctishub-masterdata-qa
git status --short
git pull --ff-only origin feat/stakeholder-profile-v2
npm run typecheck && npm test && npm run build
systemctl --user restart ctis-masterdata-qa
```

Jika salah satu perintah pemeriksaan gagal, **jangan restart**.
Tidak ada migrasi database. Perubahan belum dapat dianggap lulus
QA sampai pemeriksaan dilakukan di VM dan diverifikasi lewat browser.

### Checklist visual tambahan

1. Aktifkan Light Mode dan cek pada HP + desktop:
   **Profil Stakeholder → NDA & Persetujuan**. Form dan kartu NDA
   berlatar terang, label hitam jelas, tanggal dapat dipilih, dan
   Simpan mint. Klik Simpan dan periksa hasil/validasinya.
2. Buka Administrasi → Master Data, coba Sektor dan Pilihan
   Formulir. Hapus yang tidak diizinkan tetap **rose disabled**;
   jangan mencoba menghapus data produksi untuk sekadar menguji UI.
3. Di Pusat Dokumen, pada HP dropdown folder tampil, file
   menggunakan kartu, dan tombol Lihat membuka detail yang benar.
   Pada desktop besar, pohon folder dan tabel tetap muncul.
4. Di Kalender, seluruh tujuh hari bisa dicapai lewat scroll di panel;
   pengaturan Bulan/Minggu dan filter tetap bekerja.
5. Di Daftar Stakeholder, nama, sektor, status, tahun, tombol Lihat
   dan Arsip/Pulihkan terlihat sebagai kartu berlabel. Semua kolom
   pilihan pengguna tetap ditampilkan.
6. Cek 390, 768, 980, 1100, 1440px dalam **Light dan Dark**.
   Jika browser HP menggunakan opsi `Situs desktop`, matikan
   untuk mendapat layout mobile optimal; fallback maksimal
   1100px tetap membantu pada desktop-site yang dipersempit.
7. Cek fokus keyboard, scrolling dalam panel, pesan error,
   warna label, kontras, dan peralihan tema dengan 8 aksen.
