# Dashboard Progress — Capaian YYYY (Sektor IIV / Labeling CTIS)

## Tujuan dan desain
Mengikuti referensi laporan **Capaian 2023**: tampilkan tahun, total
**Stakeholder** yang besar, lalu grafik horizontal jumlah per kelompok yang
diurutkan menurun (terbanyak dahulu). Ini **menggantikan** grafik batang
bertumpuk lintas tahun yang kurang sesuai; dua grafik sebelumnya (distribusi
Labeling CTIS dan Tahun Mulai Implementasi) tetap dipertahankan.

Pengguna dapat memilih:
- **Tahun capaian** (opsi hanya tahun yang benar-benar ada di
  `implemented_at`; default tahun terbaru dengan data).
- **Tahun tersebut** (default): hitung hanya stakeholder yang mulai
  implementasi pada tahun yang dipilih. Judul misalnya `CAPAIAN 2023`.
- **Akumulatif s.d. tahun**: hitung stakeholder dari tahun terawal yang
  terdaftar hingga tahun pilihan, inklusif. Judul `CAPAIAN S.D. 2023`.
- **Labeling CTIS** (default sesuai contoh): batang per kategori misalnya
  Keuangan, K/L Pusat, Pemerintah Daerah, Pendidikan, dan seterusnya.
- **Sektor IIV**: batang menggunakan nilai asli `sector_id`/master
  sektor IIV, *tidak* disimpulkan dari Labeling CTIS atau Pembina Sektor.

Total KPI merupakan jumlah stakeholder terpilih dalam tahun/periode dan
status yang aktif, bukan nilai yang ditempel dari gambar contoh. Angka pada
setiap batang, nama kelompok, dan panjang batang berasal dari agregasi
database. Label dengan pembina sektor kosong tetap dihitung di mode CTIS.

## Logika data
Data menggunakan query read-only pada endpoint dashboard yang sudah ada:
`stakeholders.by_implementation_year_sector` dan
`stakeholders.by_implementation_year_ctis_label`. Masing-masing berasal
dari `Prisma groupBy(implementedAt, sectorId, ctisLabelCode, status)` dan
direkonsiliasi terhadap total stakeholder.

- Tahun dihitung dari `implemented_at` UTC. Nilai asli `YYYY` atau
  `YYYY-MM-DD` dikelompokkan pada tahun yang sama.
- `submitted_at` dan `created_at` tidak dipakai sebagai pengganti
  tahun kosong.
- Filter **Sektor IIV** di bagian atas dashboard membatasi kueri API.
  Checkbox status membatasi total dan batang yang **ditampilkan**.
- Opsi **Tampilkan belum ditetapkan** mengatur batang dengan sektor/label
  kosong. **Total KPI tetap menyertakannya**; apabila batang disembunyikan,
  teks keterangan menunjukkan berapa yang tidak diklasifikasikan.
- Opsi **Tampilkan nilai 0** menampilkan kelompok tanpa capaian (0),
  tanpa menciptakan tahun baru.
- Stakeholder tanpa tahun implementasi tidak dihitung pada capaian satu
  tahun maupun akumulatif. Jumlahnya disampaikan dalam keterangan, bukan
  diletakkan di "tahun 0".
- API tetap membutuhkan `dashboard:read` dan `stakeholders:read`;
  tidak ada data stakeholder individual yang dikirim ke grafik.
- Dashboard Internal dan data profil stakeholder tidak berubah.

## Deployment QA
Tidak memerlukan migrasi database baru jika skema Labeling CTIS sebelumnya
sudah terpasang.

```bash
cd ~/ctishub-masterdata-qa
git status --short
git pull --ff-only origin feat/stakeholder-profile-v2
npm run typecheck && npm test && npm run build
systemctl --user restart ctis-masterdata-qa
```

Jika satu tahap verifikasi gagal, jangan jalankan restart.

## Pengujian manual
1. Pilih tahun 2023: pastikan judul `CAPAIAN 2023`, label Stakeholder,
   total besar, dan batang horizontal dalam urutan terbanyak dahulu.
   Angka **71 dalam screenshot hanyalah contoh**, tidak boleh di-hardcode.
2. Mode Labeling CTIS menampilkan Keuangan, K/L Pusat, dst. sesuai
   data aktual; mode Sektor IIV menampilkan nama SKT tanpa menebak dari label.
3. Pilih 2024 lalu kembali 2023; nilai KPI dan batang ikut berganti.
4. Akumulatif s.d. 2023 mencakup tahun terawal s.d. 2023 dan tidak
   memasukkan tahun 2024. Mode tahun tersebut hanya memasukkan 2023.
5. Tahun disimpan dari input `2023` atau `2023-09-27` dihitung
   sebagai 2023; tanpa tahun tidak dihitung.
6. Cek checkbox status, filter sektor, dan opsi nilai nol/belum
   ditetapkan; total tidak menjadi ganda atau kehilangan data tersembunyi.
7. Layout mobile: tahun, dua kelompok tombol, angka besar, batang,
   dan label panjang tetap terbaca.
