# JUSTCTIS HUB — Migrasi Spreadsheet (Staging First)

## Tujuan dan batasan

Proses ini menyiapkan perpindahan **data operasional asli** dari Excel/CSV ke
PostgreSQL CTIS HUB melalui **preview sebelum impor**. Jangan menimpa database demo
atau melakukan reset/destroy pada database aktif. Database staging harus disiapkan
dan dicadangkan secara terpisah.

Import yang didukung oleh UI Administrasi > Migrasi Excel:

| Modul | Wajib | Kunci idempoten | Keterangan |
| --- | --- | --- | --- |
| Stakeholder | name, status, sector_code, stakeholder_type | Identitas otomatis dan nama unik; code lama tetap didukung | Sektor dan jenis organisasi harus aktif di Master Data |
| Kegiatan | title, activity_type, starts_at_wib, status | Identitas otomatis atau source_code lama | Waktu selesai, PIC, metode dan relasi stakeholder opsional |
| Inventaris VM | name | Identitas otomatis dari hostname/nama atau asset_code lama | OS, hypervisor, environment memakai pilihan aktif Master Data |

**Jangan unggah** password VM, token API, rahasia Telegram, private key, atau
data kredensial. Inventaris VM bukan tempat impor secret.

## Urutan migrasi

1. Backup database dan konfirmasi nama database PostgreSQL yang digunakan.
2. Siapkan database staging **yang terisolasi** dari `ctis_management_demo` dan produksi.
3. Deploy kode baru ke worktree/staging, bukan ke direktori release aktif.
4. Jalankan `npx prisma migrate deploy` dengan `DATABASE_URL` staging, lalu
   `npx prisma generate`. Perubahan database bersifat aditif:
   - `reference_options` (PR #7, diperlukan Master Data)
   - `ctis_activities.importCode` nullable + unique index (PR impor ini)
5. Jalankan `npm ci`, `npm run lint`, `npm test`, `npm run typecheck`, `npm run build`.
6. Siapkan Master Data kategori/sector yang benar melalui panel Administrasi.
7. Siapkan user impor terpisah dengan permission minimal (lihat di bawah).
8. Unduh template Excel dan masukkan **data anonim/sintetis** untuk smoke test awal.
9. Cek preview. Untuk Kegiatan/VM **seluruh baris harus valid** atau impor akan
   ditolak secara keseluruhan.
10. Untuk mengaktifkan commit Kegiatan/VM di staging, tetapkan variabel server
    `CTIS_IMPORT_WRITES_ENABLED=true`, lalu restart service staging. Defaultnya
    **false** / tidak diatur sehingga hanya preview yang dapat dilakukan.
    `NEXTAUTH_SECRET` harus diatur dan tidak dibagikan.
11. Masukkan Stakeholder **lebih dahulu**, Kegiatan setelah Stakeholder,
    kemudian Inventaris VM. Cek hitungan baris, relasi, kode duplikat dan audit log.
12. Matikan kembali `CTIS_IMPORT_WRITES_ENABLED` seusai migrasi.
13. Setelah seluruh hasil diverifikasi, susun jadwal cutover produksi
    tersendiri, lengkap dengan backup, rollback dan approval operator.

### Izin minimum untuk pengguna migrasi

Halaman Administrasi memerlukan `administration:read` (untuk navigasi).
Impor Kegiatan memerlukan **keduanya** `activities:import` dan
`activities:create`. Impor VM membutuhkan **keduanya**
`vm-assets:import` dan `vm-assets:create`.
Impor Stakeholder memakai `stakeholders:import` dari importer lama.

Permission `activities:import` dan `vm-assets:import` harus didaftarkan
oleh CLI operator `admin:grant-management` pada lingkungan yang diizinkan,
kemudian secara eksplisit diberikan ke role khusus melalui Administrasi > Role &
Permission. CLI **tidak** memberikan kedua permission tersebut otomatis
kepada administrator sistem. Jangan menggunakan akun pribadi dengan hak
administrator sistem untuk impor.

## Panduan per kolom pada template XLSX

Semua template XLSX memiliki sheet Panduan: header teknis, nama field, tanda wajib/opsional, arti/fungsi, contoh dan aturan pengisian. Keterangan mengikuti validasi importer; nama pilihan aktif tetap mengacu pada Master Data. Sheet data selalu pertama. Stakeholder diisi mulai baris 2 (tanpa baris contoh), sedangkan Kegiatan dan VM memakai baris contoh bertanda CONTOH. Contoh pada panduan bukan data untuk diimpor. Format CSV dan kontrak impor tidak berubah.

## Template XLSX dengan contoh dan dropdown

- Berlaku pada template Kegiatan dan Inventaris VM di Administrasi > Migrasi Excel.
- Baris 1 adalah header, baris 2 berwarna kuning adalah contoh. Parser mengabaikan
  contoh hanya jika penanda row_type CONTOH dan judul/nama khusus contoh cocok.
  Data asli dimulai di baris 3, dengan row_type kosong atau DATA.
- Jika contoh dipindah karena sort, penanda tetap berlaku; template lama tanpa
  row_type tetap dapat digunakan dan baris 2 data asli tetap diimpor.
- Jika hanya satu penanda contoh berubah, preview ditolak agar data tidak terlewat.
- Dropdown memakai named range dari sheet Pilihan Master Data. Pilihan jenis
  kegiatan, OS, hypervisor, dan lingkungan mengikuti Master Data aktif saat
  unduh. Metode/status kegiatan serta status VM menggunakan nilai pilihan tetap.
- Maksimum 500 baris data asli; contoh tidak dihitung. Template yang hanya
  mengandung contoh tidak dapat diimpor. CSV tetap tanpa contoh/dropdown.
- Pilihan Excel bukan pengganti validasi server. Unduh ulang setelah Master Data
  berubah. Stakeholder dapat diisi beberapa nama/ID dipisahkan titik koma.

## Struktur file

- Jenis Kegiatan `activity_type`: pilihan Master Data aktif, gunakan nama unik atau alias/ID yang dikenali; contoh `Bimbingan Teknis`.
- Status Kegiatan: `SCHEDULED` (Terjadwal/belum mulai), `ONGOING` (sedang berlangsung), `COMPLETED` (selesai), `CANCELLED` (dibatalkan). Status tidak otomatis berubah berdasarkan tanggal.
- Metode Kegiatan: `ONLINE`, `OFFLINE`, `HYBRID`.
- Tanggal/jam kegiatan: `DD-MM-YYYY HH.mm WIB`, contoh `15-12-2026 09.00 WIB`. Format lama `YYYY-MM-DD HH:mm` tetap diterima. Waktu selesai opsional, tetapi bila diisi harus sesudah mulai. PIC dan metode kosong disimpan sebagai NULL, bukan nilai buatan. Kalender menampilkan kegiatan tanpa waktu selesai hanya pada tanggal mulai.
- Kode Stakeholder pada Kegiatan: `stakeholder_codes` dipisahkan titik koma
  (`STK-001;STK-002`), dan harus mengacu ke stakeholder aktif.
- OS / hypervisor / lingkungan VM: pilih nama unik atau alias/ID **Master Data** aktif; utamakan dropdown pada XLSX.
- `source_code` dan `asset_code` bersifat **permanen** dan tidak diubah
  saat mengimpor ulang dataset. Duplikat akan ditolak dan tidak ditimpa.
- Formula dan hyperlink dalam spreadsheet ditolak. Simpan nilai mentah,
  bukan referensi formula. Maksimum 500 baris dan 2 MB per file.

## Preview dan commit

Untuk Kegiatan/VM, server menandatangani tiket preview yang terikat ke:

- SHA-256 bytes file
- Modul (Kegiatan atau Inventaris)
- Identitas user yang membuat preview
- Waktu penerbitan (kedaluwarsa setelah 20 menit)

Saat user memilih Import, tiket diperiksa dan database **divalidasi ulang**.
Seluruh baris diimpor dalam satu transaksi PostgreSQL Serializable.
Konflik, data referensi yang nonaktif, atau perubahan data antartahap akan
menyebabkan transaksi dibatalkan. Audit log mencatat hasil batch dan tiap data.

**Batasan penting:** importer Stakeholder yang sudah ada memiliki alur berbeda:
baris invalid dilewati, dan baris valid tetap dapat diimpor. Tidak ada
penghapusan data demo otomatis. Karena itu, gunakan lingkungan staging
terpisah dan tinjau laporan setiap modul.

## Verifikasi pasca impor

- Jumlah baris di laporan dan jumlah record bertambah harus sesuai.
- Tidak ada kode ganda atau relasi kegiatan ke stakeholder yang hilang.
- Jenis organisasi/jenis kegiatan/kategori VM cocok dengan Master Data.
- Catatan audit menyimpan aktor serta operasi impor.
- Uji login non-admin, role impor, serta penolakan API tanpa permission.
- Coba impor file yang sama lagi **hanya pada staging**: duplikat harus
  ditandai, tidak membuat record baru.

## Catatan untuk produksi

Migrasi ini tidak memindahkan catatan NDA, CSIRT, histori workflow, whitelist,
kredensial VM atau integrasi Hermes. Semua kategori tersebut membutuhkan
pemetaan schema dan mekanisme impor khusus setelah contoh spreadsheet aslinya
dianalisis. Mengaktifkan aplikasi di server privat memerlukan akses operator
server; CI GitHub tidak menjalankan migrasi database server.
