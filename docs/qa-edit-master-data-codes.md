# QA — Edit Kode Teknis Master Data tanpa menghapus record

**Lingkungan uji:** `~/ctishub-masterdata-qa`, Next.js port 3002,
PostgreSQL `ctis_management_qa`. Tidak diperlukan migrasi database.
Jangan menjalankan pengujian ini di release port 3001.

## Perubahan yang diinginkan

Pada Administrasi → Master Data → Edit, Administrator dapat memperbaiki
Kode Teknis sektor atau pilihan formulir. Bukan operasi DELETE atau
pembuatan data pengganti.

### Sektor

- Stakeholder memakai `sectorId` (foreign key ke `sectors.id`).
  Memperbaiki `sectors.code` tidak mengganti ID atau hubungan stakeholder.
- Kode lama dan kode baru wajib berbeda dan valid. Duplikasi dalam seluruh
  sektor ditolak HTTP 409.
- Form meminta konfirmasi saat kode berubah. API mewajibkan
  `expected_code` dan `confirm_code_change: true` agar perubahan dari
  form lama tidak diam-diam menimpa kode terkini.
- Audit event `administration.sector.code_changed` merekam kode dan nama
  lama/baru.

### Pilihan Formulir (lima kategori)

Operasional menyimpan kode dalam kolom teks biasa, bukan foreign key:

| Kategori | Tabel kolom yang dipindahkan |
|---|---|
| Jenis Organisasi | `stakeholders.stakeholderType` |
| Jenis Kegiatan | `ctis_activities.activityType` |
| Lingkungan VM | `vm_assets.environment` |
| Sistem Operasi VM | `vm_assets.operatingSystem` |
| Hypervisor | `vm_assets.hypervisor` |

- Perubahan Kode Teknis menggunakan satu transaksi database:
  lock baris referensi, tolak duplikasi, ubah seluruh kode lama pada
  record terkait termasuk record arsip, ubah kode katalog, lalu tulis
  audit event `administration.reference.code_changed`.
- ID record, relasi stakeholder, kegiatan dan VM, serta kredensial VM
  **tidak** dihapus atau dibuat ulang. Kolom `version` pada record yang
  terdampak naik agar request lama yang melakukan optimistic update
  dapat dideteksi sebagai konflik.
- `organization` pada Jenis Organisasi adalah nilai default Prisma dan
  **tidak dapat diubah**. Label tetap bisa diedit.
- API wajib menerima `expected_code` dan
  `confirm_code_change: true` untuk pergantian kode; kode sama berarti
  normal update Nama/Deskripsi/Urutan.
- API yang memvalidasi pilihan baru mengambil `FOR KEY SHARE` pada
  baris katalog, sehingga tidak dapat menyisipkan kode lama saat
  transaksi rename memegang `FOR UPDATE`. Form lama yang mencoba menulis
  kode dari snapshot sebelumnya harus menghasilkan konflik.
- Bulk import stakeholder juga memvalidasi + mengunci pilihan sampai
  selesai dalam transaksi.
- Audit mencatat kategori, kode lama, kode baru, dan
  `migrated_records`.

## UAT yang direkomendasikan

1. Login Administrator QA pada port 3002; buat sektor sintetis
   `QA_SEKTOR_SALAH`. Edit ke `QA_SEKTOR_BENAR`, lalu cek tabel
   dan Audit Log. Untuk sektor yang memiliki stakeholder sintetis,
   ulangi dan pastikan stakeholder tetap ada pada sektor yang sama.
2. Buat pilihan Jenis Kegiatan `QA_TIPE_SALAH` dengan label sintetis.
   Edit kodenya menjadi `QA_TIPE_BENAR` saat Digunakan = 0.
   Pastikan pilihan lama tidak ada dan daftar baru menampilkan kode baru.
3. Buat kegiatan QA yang menggunakan kode tersebut (di akun dengan
   permission Kegiatan), lalu ulangi koreksi kode menjadi
   `QA_TIPE_FINAL`. Pastikan kegiatan lama tetap memiliki ID yang sama,
   dapat dibuka, dan menampilkan Nama pilihan sesuai katalog.
4. Uji alternatif pada Jenis Organisasi dan VM hanya menggunakan data
   QA sintetis. Periksa jumlah `migrated_records` pada Audit Log.
5. Coba ganti ke kode yang sudah ada; API harus menolak duplikasi (409)
   dan data lama tidak berubah.
6. Buka form lama di browser lain, ubah kode lewat Administrator pertama,
   lalu simpan dari form lama. Sistem harus menolak perubahan usang,
   tidak mengembalikan kode lama.
7. Kode `organization` bawaan sistem harus tetap terkunci; Edit Nama
   diperbolehkan.
8. Login QA Auditor hanya dengan akses audit: tidak boleh bisa
   PATCH kode melalui API (403).
9. Jangan lakukan migrasi pada kode yang dipakai data produksi hingga
   beban tulis bersamaan, webhook Hermes, dan importer selesai diuji.

## Pemasangan QA sesudah PR merged dan CI hijau

Hentikan **hanya** Next.js port 3002, lalu:

```bash
cd ~/ctishub-masterdata-qa
git status --short
git fetch origin main
git merge --ff-only origin/main
NODE_ENV=production npm run build
./node_modules/.bin/next start -H 127.0.0.1 -p 3002
```

Jangan `git reset --hard`, jangan mengubah `.env.production.local`,
jangan melakukan `prisma migrate deploy`, dan jangan mengganggu
layanan release port 3001.
