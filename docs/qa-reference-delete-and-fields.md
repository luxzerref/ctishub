# QA: Hapus Pilihan Formulir dan arti Kode / Nama / Urutan

**Lingkungan:** worktree `ctishub-masterdata-qa`, port `3002`, database
`ctis_management_qa`. Perubahan ini tidak membuat migration Prisma dan
tidak menghapus data dengan sendirinya.

## Arti kolom

- **Kode**: identitas teknis yang tersimpan di record operasional; mis.
  `GOVERNMENT`. Kode tidak bisa diubah setelah dibuat karena data dan
  integrasi menyimpan nilainya sebagai referensi.
- **Nama**: label yang tampil pada dropdown untuk pengguna; mis.
  `Instansi Pemerintah`. Di form, yang tersimpan tetap kode.
- **Urutan**: angka yang mengurutkan pilihan aktif pada dropdown,
  kecil ke besar, lalu nama jika sama. Contoh 0, 10, 20, 30. Angka
  bukan ID, tingkat risiko, atau kode unik.
- `organization` adalah kode lama bawaan untuk **Organisasi (umum)**,
  dan menjadi default pada `Stakeholder.stakeholderType`. Kode ini
  dilindungi dari hard-delete walaupun saat ini dipakai 0 stakeholder.

## DELETE di lima kategori

Menu `/admin` → Master Data → Pilihan Formulir kini menampilkan
tombol trash **Hapus** dan jumlah **Digunakan** untuk:
1. Jenis Organisasi: `Stakeholder.stakeholderType`.
2. Jenis Kegiatan: `CtisActivity.activityType`.
3. Lingkungan VM: `VmAsset.environment`.
4. Sistem Operasi VM: `VmAsset.operatingSystem`.
5. Hypervisor: `VmAsset.hypervisor`.

Untuk opsi yang belum dipakai, konfirmasi melalui dialog browser
mengirim `DELETE /api/v1/admin/reference-options/:id`.
Server tetap mengecek permission `administration:manage-master-data`,
status pemakaian, dan kode sistem yang dilindungi. Jika opsi dipakai,
API mengembalikan HTTP 409 `REFERENCE_IN_USE`; jika kode default,
HTTP 409 `REFERENCE_DEFAULT_PROTECTED`. Solusinya **Nonaktifkan**
agar record historis tetap terbaca. Keberhasilan DELETE dicatat sebagai
`administration.reference.deleted` dengan kategori/kode/label pada
Audit Log.

**Penting:** `reference_options` belum memiliki foreign key dari
kolom-kolom kode operasional. Karena itu, validasi ulang dilakukan pada
transaksi penghapusan, dan pemasangan untuk production perlu uji
konkurensi saat import/penulisan data berlangsung. Hindari
penghapusan label yang sudah digunakan.

## Pengujian QA

- Buka tab Pilihan Formulir pada setiap kategori; pastikan tombol
  **Hapus** muncul dan kolom Digunakan terisi.
- Buat data sintetis baru `QA_DELETE_TEST`, Nama `Uji Hapus QA`,
  Urutan 90. Cancel pada dialog konfirmasi: data harus tetap ada.
- Ulangi lalu setujui: opsi hilang, Audit Log menunjukkan
  `administration.reference.deleted`.
- Coba pada data yang punya pemakaian: tombol Hapus disabled.
  Tetap bisa memakai Nonaktifkan.
- Pada kategori Jenis Organisasi, kode `organization` tidak bisa
  dihapus karena nilai default Prisma.
- Aktifkan filter/search/sort yang telah tersedia dan cek tampilan
  kolom Digunakan pada layar kecil.
- Uji sebagai QA Auditor tanpa izin manage-master-data: API DELETE
  harus mengembalikan 403.
- Setelah login ulang, opsi deleted tidak muncul di dropdown.
  Opsi nonaktif yang telah dipakai tetap terjaga dalam record lama.

## Deploy setelah CI/merge

Hentikan hanya Next.js QA 3002 (jangan port 3001), lalu:

```bash
cd ~/ctishub-masterdata-qa
git status --short
git fetch origin main
git merge --ff-only origin/main
NODE_ENV=production npm run build
./node_modules/.bin/next start -H 127.0.0.1 -p 3002
```

Jika ada perubahan lokal atau merge tidak bisa fast-forward, jangan
gunakan `git reset --hard`. Tidak perlu `prisma migrate deploy`.
