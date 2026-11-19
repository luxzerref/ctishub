# QA: sektor DELETE, tabel Administrasi, dan wallpaper sidebar

Pembaruan ini hanya menyediakan **fungsi aplikasi**. Tidak ada penghapusan
data atau deployment otomatis. Uji di `ctishub-masterdata-qa` pada port
`3002`; jangan menghentikan instance release `ctishub-release-ui-v2`
di port `3001`.

## Penghapusan sektor (baru)

`DELETE /api/v1/admin/sectors/:id` memerlukan permission
`administration:manage-master-data` yang valid dan sesi yang masih aktif.

- Sektor dengan **0 stakeholder** dapat dihapus permanen sesudah dialog
  konfirmasi. Event `administration.sector.deleted` menyimpan
  `code` dan `name` di Audit Log.
- Sektor yang telah direlasikan ke **1 atau lebih stakeholder** tidak
  boleh dihapus; API menjawab HTTP 409 `SECTOR_IN_USE`. Gunakan
  **Nonaktifkan** untuk menjaga riwayat dan hubungan data.
- Pemeriksaan dilakukan kembali di database, di bawah **row lock**
  sektor pada transaksi Postgres, sebelum DELETE dan Audit Log; tidak
  mengandalkan jumlah stakeholder yang tercetak di browser.
- HTTP 401/403 menolak tanpa menyentuh database.
- Tidak tersedia hapus pengguna maupun role sistem melalui perubahan ini.

## Tabel Administrasi

Lima tabel punya kontrol **Cari, Filter, Urutkan, arah naik/turun**:

| Tabel | Cakupan Cari | Filter | Urut |
|---|---|---|---|
| Sektor | kode, nama, deskripsi | aktif/nonaktif | nama, kode, penggunaan, status |
| Pilihan Formulir | kode, label, deskripsi | kategori (sudah ada) dan status | urutan, nama, kode, status |
| Pengguna | nama, email, role | aktif/nonaktif | nama, email, jumlah role, status |
| Role & Permission | kode, nama, deskripsi | aktif/nonaktif | nama, kode, jumlah user, permission, status |
| Audit Log | tindakan, entitas, ID, aktor | tipe entitas | waktu, aktor, tindakan, entitas |

Operasi filter/urut berlangsung pada **data yang sudah dimuat**. API
Audit Log tetap membatasi 100 aktivitas terbaru; pencarian di tabel
Audit Log bukan pencarian riwayat tanpa batas dan jumlah sektor
dibatasi oleh API maksimal 500. Untuk riwayat penuh dibutuhkan
pagination/filter backend terpisah.

## Sidebar

Panel ilustrasi kiri bawah sekarang memakai
`/assets/login-cityscape.svg` yang sama dengan `/login`, tanpa
mengganti atau menduplikasi aset. Versi pada judul sidebar
diselaraskan ke v1.0.

## Prosedur deployment QA

Sebelum perintah `git`, cek apakah worktree bersih dan hentikan hanya
proses QA pada port 3002 dari terminalnya.

```bash
cd ~/ctishub-masterdata-qa
git status --short
git fetch origin main
git merge --ff-only origin/main
NODE_ENV=production npm run build
./node_modules/.bin/next start -H 127.0.0.1 -p 3002
```

Jika ada perubahan lokal atau merge gagal, jangan paksa reset. Tidak
dibutuhkan migrasi Prisma.

## UAT manual

1. Masuk sebagai Administrator QA, buka `/admin` → Master Data →
   Sektor.
2. Cari `QA_TEST_001`, filter status **Nonaktif**, urut berdasarkan
   kode, lalu uji tombol arah sort.
3. Pastikan `QA_TEST_001` masih 0 stakeholder dan tidak dibutuhkan
   untuk pengujian selanjutnya. Klik **Hapus** dan periksa dialog
   konfirmasi. Tekan **Batal** dahulu; data tidak boleh hilang.
4. Ulangi dan konfirmasi penghapusan. Pastikan sektor hilang dan event
   `administration.sector.deleted` muncul di Audit Log.
5. Gunakan atau buat sektor sintetis dengan stakeholder QA yang terkait.
   Tombol hapus harus nonaktif, sedangkan **Nonaktifkan** masih bekerja.
   Pastikan API juga menolak DELETE pada sektor yang dipakai dengan
   HTTP 409 (uji dari devtools hanya bila sudah menyimpan ID sektor
   yang benar).
6. Uji toolbar pada Pilihan Formulir, Pengguna, Role, Audit Log:
   pencarian, filter, pilihan urut, urutan naik/turun, serta keadaan
   tanpa hasil; data asli tidak berubah.
7. Periksa ilustrasi kiri bawah sesuai dengan kota digital pada login
   di tema terang dan gelap, termasuk pada layar laptop kecil.
8. Login sebagai QA Auditor dan pastikan tidak mendapatkan tombol/API
   manajemen sektor (HTTP 403); status sesi lama tetap ditangani
   oleh mekanisme session lock.
