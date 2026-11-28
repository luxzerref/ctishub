# Dashboard Progress — Tahun Mulai Implementasi menurut Sektor IIV atau Labeling CTIS

## Perubahan
Satu grafik baru ditambahkan di bawah dua grafik Labeling CTIS dan Tahun Mulai
Implementasi sebelumnya; keduanya **tetap dipertahankan**.

- Tampilan default **Sektor IIV**: satu batang bertumpuk per tahun implementasi,
  dibagi menurut `sector_id` di profil. Nama/kode sektor diambil dari master
  sektor yang sudah ada; bukan dari Pembina Sektor atau Labeling CTIS.
- Tombol **Labeling CTIS**: batang yang sama dikelompokkan menurut
  `ctis_label_code`, termasuk stakeholder yang belum memiliki Pembina Sektor.
- Jumlah di atas batang adalah total dalam tahun tersebut berdasarkan kategori
  dan status yang sedang *ditampilkan*. Hover/fokus ke segmen batang untuk
  mengetahui nama kelompok dan jumlahnya. Legenda menampilkan total tiap
  kelompok sepanjang tahun yang ada.
- Kode label tidak ditampilkan di judul; tampil nama manusiawi seperti K/L
  Pusat, Pendidikan, TIK, dan seterusnya.
- Kategori dengan nilai 0 hanya muncul jika `Tampilkan nilai 0` dipilih.
  `Tampilkan belum ditetapkan` mengendalikan kategori dengan sektor/label
  NULL. Tahun NULL **bukan** kalender: jumlahnya dilaporkan terpisah di bawah
  grafik, tidak membuat batang `Tahun 0`.

## Perhitungan dan batasan
Kunci waktu adalah tahun UTC dari `implemented_at`. YYYY yang disimpan
sebagai 1 Januari untuk kompatibilitas serta tanggal lengkap YYYY-MM-DD
bergabung ke tahun yang sama. `submitted_at` dan `created_at` **tidak**
digunakan sebagai pengganti nilai kosong.

Backend menambahkan satu Prisma `groupBy` terhadap
`implementedAt,sectorId,ctisLabelCode,status` dalam transaksi yang sama
dengan agregasi dashboard lain. Hasilnya dikonsolidasikan menjadi dua tabel
agregat anonim:

- `stakeholders.by_implementation_year_sector`
- `stakeholders.by_implementation_year_ctis_label`

Masing-masing mencakup `year`, `category_code`, `status`, dan `count`.
Backend memastikan kedua kumpulan hitungan **masing-masing** berjumlah sama
dengan total stakeholder di filter tersebut. Kueri tidak mengembalikan
identitas stakeholder dan tetap memerlukan permission `dashboard:read`
serta `stakeholders:read`.

Grafik mengikuti filter sektor IIV yang dipilih di bagian atas dashboard
(server-side) dan status checkbox (client-side), tanpa mengubah totals API,
memodifikasi klasifikasi, atau memengaruhi Dashboard Internal.

## QA
Tidak ada migrasi database tambahan *jika* skema yang berisi `ctis_label_code`
dan `implemented_at` sudah terpasang. Setelah pull:

```bash
cd ~/ctishub-masterdata-qa
git status --short
git pull --ff-only origin feat/stakeholder-profile-v2
npm run typecheck && npm test && npm run build
systemctl --user restart ctis-masterdata-qa
```

Jika salah satu tahap gagal, jangan lanjutkan restart.

Uji manual:
1. Tahun 2023 berisi stakeholder dengan Sektor SKT001 dan SKT006; pada mode
   Sektor IIV batang 2023 terdiri dari dua warna dan legenda nama sektor.
2. Stakeholder yang sama memiliki Labeling CTIS K/L Pusat dan TIK; mode Labeling
   CTIS membagi batang 2023 menurut dua label, **tanpa** memakai Pembina Sektor.
3. Tanggal lengkap 2023-09-27 dan input 2023 masuk ke tahun yang sama.
4. Stakeholder `implemented_at = NULL` tidak masuk batang mana pun dan tidak
   diberi tahun buatan. Cek hitungan "tanpa tahun" pada opsi belum ditetapkan.
5. Filter sektor IIV, filter status, dan opsi nilai 0/belum ditetapkan
   memengaruhi grafik yang terlihat dengan benar.
6. Dashboard Internal tetap sama. Akses tanpa `stakeholders:read` tidak
   menerima rincian klasifikasi via API.
7. Periksa desktop dan mobile: legenda tetap terbaca, grafik dapat di-scroll
   horizontal bila banyak tahun, tombol mode dapat dioperasikan melalui keyboard.
