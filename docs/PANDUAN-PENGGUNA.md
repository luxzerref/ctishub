# Panduan Pengguna JUSTCTIS

> Edisi QA — baseline `ab8f17d` dengan pembaruan editor metadata NDA terpadu, 9 Desember 2026. Panduan operasional ini menjelaskan fitur yang tersedia pada checkpoint tersebut, bukan pengganti SOP, kebijakan klasifikasi, atau persetujuan instansi. Nama tombol dapat berbeda berdasarkan izin, fitur yang diaktifkan, dan versi aplikasi.

## Daftar isi

1. [Pengenalan dan prinsip data](#1-pengenalan-dan-prinsip-data)
2. [Menu dan akses](#2-menu-dan-akses)
3. [Registrasi dan pengelolaan stakeholder](#3-registrasi-dan-pengelolaan-stakeholder)
4. [Pusat Dokumen dan pengaitan file](#4-pusat-dokumen-dan-pengaitan-file)
5. [Metadata khusus NDA/PKS](#5-metadata-khusus-ndapks)
6. [Memilih NDA utama](#6-memilih-nda-utama)
7. [Reminder masa berlaku](#7-reminder-masa-berlaku)
8. [Perubahan file di Nextcloud](#8-perubahan-file-di-nextcloud)
9. [Kegiatan, kalender, dan impor](#9-kegiatan-kalender-dan-impor)
10. [Pemecahan masalah](#10-pemecahan-masalah)
11. [Checklist operasional](#11-checklist-operasional)
12. [Batasan dan referensi teknis](#12-batasan-dan-referensi-teknis)

## 1. Pengenalan dan prinsip data

JUSTCTIS (CTIS Hub) adalah workspace internal untuk mengelola profil stakeholder, progres implementasi, kegiatan, kalender, dokumen, dan informasi operasional. Pusat Dokumen mengelola metadata dan hubungan file dengan stakeholder atau kegiatan, sedangkan Nextcloud menyimpan file fisik.

| Entitas | Fungsi | Sumber data |
| --- | --- | --- |
| Stakeholder | Profil dan status implementasi organisasi | PostgreSQL |
| Dokumen | Identitas permanen dokumen, metadata arsip dan relasi | PostgreSQL |
| File fisik | Isi PDF atau dokumen Office | Nextcloud |
| Indeks file | Daftar file dan identitas hasil sinkronisasi | PostgreSQL |
| Perjanjian NDA | Nomor kedua pihak, penandatangan, tanggal, masa berlaku | PostgreSQL |
| Pilihan NDA utama | Perjanjian yang ditetapkan untuk stakeholder tertentu | PostgreSQL |
| Kegiatan | Agenda dan kegiatan yang tercatat | PostgreSQL |

Prinsip utama: **satu file fisik, satu registrasi dokumen, beberapa relasi jika diperlukan**. Document ID adalah identitas logis di JUSTCTIS. File ID dan ETag Nextcloud digunakan untuk memeriksa representasi file; nama file bukan identitas permanen. Mengaitkan file ke stakeholder tidak berarti menyetujui NDA atau mengubah status implementasi.

```mermaid
flowchart TD
    NC["Nextcloud: file fisik"] --> IDX["Indeks dan identitas file"]
    IDX --> DOC["Pusat Dokumen: registrasi dan metadata arsip"]
    DOC --> SH["Relasi stakeholder"]
    DOC --> ACT["Relasi kegiatan"]
    SH --> NDA["Metadata perjanjian NDA/PKS per pasangan dokumen-stakeholder"]
    NDA --> SEL["Pemilihan satu NDA utama di profil stakeholder"]
    SEL --> REM["Label masa berlaku, filter, dan reminder"]
```

## 2. Menu dan akses

Masuk melalui alamat JUSTCTIS resmi yang diberikan administrator. Gunakan akun sendiri, bukan akun bersama. Menu, tindakan tulis, pratinjau, dan unduh mengikuti role, izin kategori, serta konfigurasi yang aktif.

| Menu | Kegunaan |
| --- | --- |
| Progress Implementasi | Ringkasan perkembangan stakeholder |
| Internal Tim | Dashboard operasional internal |
| Stakeholder | Daftar dan profil organisasi, dokumen, NDA, aset whitelist, riwayat |
| Kegiatan & Tim | Daftar dan pengelolaan kegiatan |
| Kalender | Jadwal kegiatan dan impor iCalendar |
| Pusat Dokumen | File manager Nextcloud, metadata, relasi, verifikasi dan peninjauan versi |
| Aset & Infrastruktur | Pengelolaan informasi aset dan infrastruktur sesuai hak akses |
| Administrasi | Master Data, pengguna/role, audit dan fitur administrasi sesuai izin |
| Keuangan & Dinas | Halaman Coming Soon pada checkpoint panduan ini |

Akses baca Pusat Dokumen saja tidak memberi hak unduh semua file. Akses metadata, file fisik dan pengubahan relasi tetap dibatasi. Jangan mengubah izin atau menonaktifkan validasi hanya untuk membuat sebuah tombol muncul. Hubungi administrator bila tindakan yang sah tidak tersedia.

**Penting:** lingkungan QA yang masih menggunakan HTTP hanya untuk dokumen dummy/nonrahasia sampai HTTPS tersedia. Jangan memasukkan data nyata, isi NDA, IP sensitif, atau credential ke fixture uji, screenshot publik, maupun GitHub.

## 3. Registrasi dan pengelolaan stakeholder

### 3.1 Stakeholder baru

1. Buka **Stakeholder → Tambah Stakeholder**.
2. Cari terlebih dahulu organisasi untuk menghindari profil ganda.
3. Isi profil sesuai form: identitas, nama resmi/nama tampilan, sektor, jenis organisasi dan data relevan lainnya. Gunakan pilihan Master Data aktif; jangan menebak sektor atau kode.
4. Isi PIC dan informasi pengajuan/implementasi yang diketahui. Jika hanya mengetahui tahun, gunakan presisi tahun pada field yang mendukungnya; jangan membuat tanggal fiktif.
5. Simpan. Gunakan **Lihat Profil** pada pesan sukses.
6. Periksa identitas dan klasifikasi pada Overview. Lengkapi dokumen, progres dan aset dari tab masing-masing.

### 3.2 Ringkasan, filter dan urutan direktori

Panel Pencapaian Implementasi menampilkan semua status (Aktif, Proses, Antrian, Minat, Kadaluwarsa). Proporsi aktif dihitung dari jumlah seluruh status dalam cakupan filter selain status implementasi, bukan terhadap target tahunan. Klik kartu status untuk memasang atau melepas filter tersebut. Distribusi sektor dan jumlah data daftar mengikuti seluruh filter. Sub-sektor dapat dipilih setelah sektor dipilih. Filter mempunyai label, pencarian, urutan, pilihan arsip sesuai izin, dan pemilih kolom; Reset filter mengembalikan urutan default.

Urutan awal daftar adalah Tahun implementasi · terbaru, menggunakan tanggal mulai implementasi yang sudah tercatat sebelum pagination di server. Tanggal kosong selalu di bagian akhir, termasuk saat urutan dibalik. Tanggal yang sama diurutkan menurut nama dan ID. Tahun saja tetap ditampilkan sebagai tahun; tidak ada perubahan tanggal existing. Gunakan pilihan urutan atau klik header Tahun mulai implementasi untuk mengubah arah. Halaman utama menu tidak lagi menampilkan breadcrumb tunggal; breadcrumb detail tetap tersedia.

### 3.3 Tab profil

| Tab | Fungsi |
| --- | --- |
| Overview | Identitas, klasifikasi, PIC dan ringkasan informasi stakeholder |
| Progres Implementasi | Timeline, milestone dan informasi implementasi yang tercatat |
| Dokumen | File yang terhubung dan tindakan unggah/pilih dari Pusat Dokumen |
| NDA & Persetujuan | Daftar NDA terkait, pemilihan NDA utama, masa berlaku dan riwayat persetujuan |
| Aset Whitelist | Inventaris IP/CIDR/domain dan metadata status whitelist; bukan otomatisasi firewall |
| Riwayat Aktivitas | Riwayat aktivitas yang dicatat sistem |

Status implementasi dan masa berlaku NDA merupakan dua hal terpisah. Status Aktif pada profil stakeholder tidak berarti NDA-nya aktif. Tindakan arsip stakeholder bukan penghapusan permanen; pastikan pengarsipan memang diperlukan.

## 4. Pusat Dokumen dan pengaitan file

### 4.1 Kategori

| Dokumen Stakeholder | Dokumen Internal |
| --- | --- |
| NDA - Perjanjian Kerja Sama | Notula Kegiatan |
| BAST Akun | SOP |
| Form Narahubung | Proses Bisnis |
| Form Registrasi | Petunjuk Teknis (Juknis) |
| Surat Permohonan | Bahan Paparan |
| Laporan Pelaksanaan Implementasi | Laporan Lainnya |

Pilih kategori yang benar. Pemilih dokumen dalam profil stakeholder terbatas pada enam kategori Dokumen Stakeholder yang diizinkan.

### 4.2 Tentukan apakah perlu upload

| Keadaan | Tindakan |
| --- | --- |
| File baru dan belum tersedia di cloud | Unggah sekali melalui Pusat Dokumen atau profil stakeholder |
| Sudah ada di Pusat Dokumen | Pilih dari Pusat Dokumen; jangan upload lagi |
| Ada di Nextcloud tetapi belum muncul | Sinkronkan kategori terkait, lalu pilih atau registrasikan |
| Sudah terkait stakeholder | Gunakan relasi existing; jangan buat relasi ganda |
| Identitas file tidak lengkap, berubah, atau hilang | Periksa file dan rekonsiliasi terlebih dahulu |

### 4.3 Upload file baru dari Pusat Dokumen

1. Buka **Pusat Dokumen**, pilih kategori.
2. Klik **Unggah Dokumen**.
3. Pilih PDF, DOCX, XLSX, atau PPTX; ukuran maksimal 20 MB dan tidak boleh kosong.
4. Klik **Simpan ke Nextcloud**. Perhatikan pesan keberhasilan atau peringatan.
5. Cari file tersebut, klik **Lihat**. Gunakan **Registrasi Metadata** bila belum terdaftar atau **Edit Metadata** bila sudah terdaftar.
6. Isi metadata arsip, kaitkan stakeholder/kegiatan yang benar, dan klik **Simpan Metadata**.
7. Jika file telah berhasil diunggah tetapi metadata belum tercatat, jangan upload lagi. Periksa Pusat Dokumen dan Nextcloud; lakukan sinkronisasi/registrasi yang sesuai.

### 4.4 Upload langsung dari profil stakeholder

Buka **Stakeholder → profil → Dokumen → Unggah untuk Stakeholder**. Pilih kategori dan file, periksa tujuan stakeholder, lalu klik **Simpan & Kaitkan**. Setelah berhasil, dokumen muncul pada daftar Dokumen Terkait. Lengkapi metadata melalui detail di Pusat Dokumen.

### 4.5 Menggunakan file yang sudah tersedia

1. Buka **Stakeholder → profil → Dokumen → Pilih dari Pusat Dokumen**.
2. Pilih Jenis dokumen. Cari berdasarkan judul, nama file, atau nomor referensi.
3. Pilih dokumen, periksa tanggal/referensi dan jumlah stakeholder terkait; gunakan **Lihat dokumen (tab baru)** jika perlu.
4. Centang pernyataan bahwa dokumen memang berkaitan dengan stakeholder tersebut.
5. Klik **Kaitkan Dokumen**.
6. Periksa daftar Dokumen Terkait dan metadata di Pusat Dokumen.

File yang sudah diregistrasi tidak dibuat ulang. Relasi lama ke stakeholder/kegiatan lain tetap dipertahankan. File terindeks yang belum diregistrasi dapat dibuatkan satu registrasi minimal setelah pemeriksaan identitas. Sistem menolak identitas yang berubah atau sudah dimiliki record lain. Deteksi ini tidak menjamin menemukan dua file dengan isi sama tetapi identitas berbeda.

### 4.6 Metadata arsip

| Field | Pengisian |
| --- | --- |
| Judul dokumen | Judul yang mudah dicari dan menggambarkan file |
| Nomor/Referensi Dokumen | Referensi surat atau arsip; khusus NDA bukan pengganti dua nomor perjanjian |
| Tanggal Dokumen | Tanggal dokumen/arsip sesuai informasi yang diketahui |
| Klasifikasi | Sesuai kebijakan instansi; jangan menebak |
| Catatan | Keterangan tambahan yang diperlukan |
| Hubungkan ke Stakeholder | Pilih organisasi yang berkaitan; pertahankan relasi existing yang masih benar |
| Hubungkan ke Kegiatan | Pilih kegiatan yang berkaitan jika tersedia |

Simpan perubahan arsip dan relasi dengan **Simpan Metadata**. Form ini tidak mengubah isi file fisik, tidak memindahkan file, dan tidak menciptakan keputusan persetujuan.

## 5. Metadata khusus NDA/PKS

**Isi metadata perjanjian di Pusat Dokumen, bukan di profil stakeholder.** Form hanya tersedia untuk kategori NDA - Perjanjian Kerja Sama.

### 5.1 Langkah pengisian

1. Buka **Pusat Dokumen → Dokumen Stakeholder → NDA - Perjanjian Kerja Sama**.
2. Cari file yang benar, klik **Lihat**, kemudian **Edit Metadata** (atau registrasikan dahulu).
3. Pastikan stakeholder terkait sudah benar, atau tambahkan melalui **Hubungkan ke Stakeholder**. Registrasi, relasi dan metadata perjanjian dapat diisi pada form yang sama.
4. Pada **Metadata Perjanjian NDA/PKS**, stakeholder tunggal dipilih otomatis. Jika ada beberapa, pilih pihak yang akan diisi. Metadata existing dimuat untuk pihak tersebut; pihak lain tidak ditimpa.
5. Bila belum ada perjanjian terkait, pilih **Gunakan catatan lama: ...** jika NDA sebelumnya sudah dicatat tanpa file, atau **Buat metadata perjanjian baru** bila memang belum pernah dicatat. Jangan membuat catatan baru untuk perjanjian yang sama.
6. Isi form berikut berdasarkan dokumen asli. Konfirmasi Final hanya untuk naskah final yang benar-benar telah diperiksa.
7. Klik **Simpan Metadata** satu kali. Perubahan arsip, relasi dan metadata NDA yang dipilih disimpan dalam satu transaksi; jika validasi gagal, tidak ada penyimpanan sebagian. Bila hanya ingin melengkapi arsip, gunakan pilihan Simpan arsip saja.
8. Periksa ringkasan Metadata Perjanjian NDA/PKS pada detail dokumen.

### 5.2 Kamus field NDA

| Field | Arti dan aturan pengisian |
| --- | --- |
| Status dokumen NDA | Belum dikonfirmasi, Draft / non-final, atau Final. Final bukan persetujuan otomatis. |
| Nomor NDA BSSN | Nomor perjanjian dari BSSN |
| Nomor NDA Stakeholder | Nomor perjanjian dari pihak stakeholder; untuk record baru isi minimal satu nomor yang diketahui |
| Nomor/referensi lama (belum dipetakan) | Field kompatibilitas untuk catatan lama; jangan menebak pihak pemilik nomor |
| Nama pejabat BSSN | Nama pejabat yang menandatangani naskah |
| Jabatan pejabat BSSN | Jabatan pada saat penandatanganan |
| Nama pejabat stakeholder | Penandatangan pihak stakeholder, bukan otomatis PIC |
| Jabatan pejabat stakeholder | Jabatan pada saat penandatanganan |
| Tanggal ditandatangani | Tanggal tanda tangan berdasarkan naskah |
| Berlaku mulai | Tanggal efektif sesuai ketentuan naskah; dapat berbeda dari tanggal tanda tangan |
| Jenis masa berlaku | Memiliki tanggal berakhir, Tanpa batas waktu, atau Belum diketahui/belum dikonfirmasi |
| Berlaku hingga | Wajib jika memiliki tanggal berakhir; tidak boleh sebelum tanggal efektif |
| Pemilik metadata | Pihak/penanggung jawab metadata sesuai ketentuan internal |
| Referensi tambahan / lama | Rujukan lain yang diperlukan, bukan pengganti nomor kedua pihak |
| Klasifikasi | Klasifikasi perjanjian sesuai kebijakan |
| Catatan | Keterangan relevan yang diperbolehkan |

Untuk satu file yang berkaitan dengan beberapa stakeholder, metadata perjanjian dipelihara per pasangan dokumen dan stakeholder. Isi satu stakeholder per penyimpanan. Jangan menyalin nomor atau penandatangan antar pihak tanpa memeriksa naskah. Klasifikasi dan catatan umum diisi sekali; nilai lama identik untuk NDA terpilih mengikuti perubahan field umum, nilai khusus yang berbeda tetap ditampilkan dan dipertahankan. Referensi serta tanggal arsip tetap opsional dan berbeda dari nomor serta tanggal perjanjian.

**Tanggal kosong bukan berarti tanpa batas waktu.** Pilih Tanpa batas waktu hanya jika ketentuan naskah mengonfirmasinya. Jika belum diketahui, pilih Belum diketahui dan jangan mengisi tanggal rekaan.

## 6. Memilih NDA utama

### 6.1 Syarat pilihan

Satu stakeholder dapat memiliki banyak NDA, tetapi maksimal satu NDA utama. Dokumen yang dapat baru dipilih harus:

- Berada di kategori NDA/PKS, mempunyai registrasi perjanjian, dan terkait dengan stakeholder yang sama.
- Tidak sedang diarsipkan atau telah diarsipkan.
- Berstatus **Final** pada metadata perjanjian.
- Tidak berstatus Kedaluwarsa atau Belum berlaku (tanggal efektif di masa depan).

Final dengan masa berlaku Belum diketahui masih dapat dipilih secara eksplisit setelah peringatan; label masa berlakunya tetap Belum diketahui, bukan Aktif. Pilihan utama tidak membuktikan keberadaan file atau keaslian tanda tangan, sehingga isi dan kondisi file perlu diperiksa sesuai prosedur.

### 6.2 Cara menetapkan

1. Dari Pusat Dokumen, klik **Pilih NDA utama di profil stakeholder**, atau buka profil stakeholder → **NDA & Persetujuan**.
2. Pada **NDA utama yang digunakan**, pilih perjanjian Final yang sesuai.
3. Periksa nomor dan masa berlaku pada daftar perjanjian.
4. Centang **Saya mengonfirmasi pilihan NDA utama ini.**
5. Klik **Simpan pilihan NDA utama**.
6. Pastikan ringkasan NDA utama dan label masa berlaku pada Daftar Stakeholder sudah sesuai.

Jika pilihan berwarna abu-abu meskipun label tanggalnya Aktif, lihat status dokumen. **Belum dikonfirmasi atau Draft belum dapat dijadikan NDA utama.** Klik **Lihat / Edit Metadata NDA**, buka Edit Metadata di Pusat Dokumen, konfirmasi Final jika benar, simpan form perjanjian, kemudian kembali ke profil dan muat ulang.

### 6.3 Penggantian dan pelepasan pilihan

- Untuk perpanjangan berupa perjanjian baru, registrasikan file dan metadata perjanjian baru. Setelah final dan berlaku, pilih sebagai NDA utama. NDA sebelumnya otomatis menjadi Historis.
- Untuk membatalkan pemilihan, pilih **Tidak memilih NDA utama**, centang konfirmasi, dan simpan. File, metadata, persetujuan dan riwayat tetap tercatat.
- Jika NDA utama kedaluwarsa, sistem tidak otomatis memilih pengganti. Label menjadi Kedaluwarsa sampai operator mengambil tindakan yang sesuai.
- Sebelum mengubah referensi file atau mengubah status Final pada NDA utama, ganti/lepas pilihan utama terlebih dahulu.
- Keputusan persetujuan yang sudah tercatat tetap terpisah; menyimpan metadata, mengonfirmasi Final, dan memilih NDA utama bukan tindakan menyetujui perjanjian secara formal.

## 7. Reminder masa berlaku

Ada tiga dimensi status yang tidak boleh dicampur:

| Dimensi | Contoh | Makna |
| --- | --- | --- |
| Status dokumen NDA | Belum dikonfirmasi / Draft / Final | Tahap pemeriksaan naskah |
| Pemilihan | Belum dipilih / NDA utama / Historis | Perjanjian mana yang dipakai stakeholder |
| Masa berlaku | Aktif / Segera berakhir / Kedaluwarsa | Hasil evaluasi tanggal |

### 7.1 Label otomatis

| Label | Kondisi | Tindakan operator |
| --- | --- | --- |
| Aktif | Tersisa lebih dari 30 hari | Monitor secara rutin |
| Segera berakhir | Tersisa 1–30 hari | Koordinasikan peninjauan atau perpanjangan |
| Berakhir hari ini | Tanggal berakhir adalah hari ini | Segera periksa tindak lanjut |
| Kedaluwarsa | Tanggal berakhir sudah lewat | Tinjau kondisi perjanjian; pilih pengganti jika sudah tersedia |
| Tanpa batas waktu | Dipilih secara eksplisit tanpa tanggal berakhir | Monitor perubahan ketentuan |
| Belum diketahui | Masa berlaku belum terkonfirmasi | Periksa naskah dan lengkapi metadata |
| Belum berlaku | Tanggal efektif di masa depan | Tunggu tanggal efektif; tidak bisa baru dipilih sebagai utama |
| Belum dipilih | Sudah ada perjanjian formal, belum memilih NDA utama | Tentukan NDA utama yang sesuai |
| Belum ada NDA | Belum ada record perjanjian formal, walau file mungkin telah terhubung | Lengkapi metadata di Pusat Dokumen |

Perhitungan menggunakan tanggal kalender WIB (UTC+7). H-1 bulan di sistem berarti tepat **30 hari kalender**, bukan mundur satu bulan kalender. Tanggal berakhir sendiri masih ditampilkan sebagai Berakhir hari ini; pada hari berikutnya menjadi Kedaluwarsa.

### 7.2 Monitoring

Buka **Stakeholder**, aktifkan kolom **Masa berlaku NDA** bila disembunyikan oleh pemilih kolom. Gunakan filter masa berlaku untuk meninjau NDA utama yang segera berakhir, kedaluwarsa, atau belum dipilih. Klik label/tautan menuju tab NDA stakeholder bila tersedia.

Contoh ilustratif: NDA utama berakhir 8 Januari 2027. Pada 9 Desember 2026 labelnya Segera berakhir (30 hari); pada 8 Januari Berakhir hari ini; mulai 9 Januari Kedaluwarsa. NDA historis yang berakhir lebih awal tidak masuk hitungan reminder utama.

Reminder saat ini **berupa label, peringatan dan filter dalam aplikasi**, bukan notifikasi terjadwal ke email/Telegram. Status implementasi stakeholder tidak berubah secara otomatis.

## 8. Perubahan file di Nextcloud

Nama file dan lokasi dapat berubah, tetapi hubungan dokumen harus dipertahankan berdasarkan identitas.

| Kondisi | Penanganan |
| --- | --- |
| Rename dalam kategori sama, File ID dan ETag sama, tanpa konflik | Sinkronkan Nextcloud; rekonsiliasi nama dapat terjadi otomatis jika scan memenuhi syarat dan pengguna berizin |
| Rename dengan ETag berbeda / lokasi berubah | Perbaiki Tautan untuk mencari identitas lama; tinjau versi bila ETag berubah |
| Pindah kategori | Perbaiki Tautan secara manual dengan izin kedua kategori; NDA terkait perjanjian formal tidak boleh dipindahkan keluar NDA/PKS tanpa penyelesaian relasinya |
| Isi file ditimpa / ETag berubah | Tinjau Versi / Pengganti |
| File dihapus, kemudian file baru memakai nama yang sama | Jangan anggap sebagai file lama; tinjau identitas baru |
| File terhapus tanpa pengganti | Metadata dan relasi dipertahankan; periksa file di cloud |
| Nextcloud timeout/gagal sinkron | Coba kembali; kegagalan akses bukan bukti penghapusan |
| Identitas lama tidak lengkap | Verifikasi File jika tersedia; bila tidak dapat diverifikasi, eskalasi ke administrator |

### 8.1 Sinkronisasi dan relink

1. Buka Pusat Dokumen, pilih kategori, klik **Sinkronkan Nextcloud**.
2. Periksa profil dokumen dari relasi stakeholder atau dari daftar file.
3. Jika file belum cocok dan tombol **Perbaiki Tautan** tersedia, gunakan panel untuk mencari kandidat File ID yang sama. Periksa kandidat serta konfirmasi.
4. Pastikan nama/lokasi terbaru dan hubungan stakeholder/kegiatan tetap benar.
5. Jika ETag berubah, lanjutkan peninjauan versi; relink bukan persetujuan isi baru.

File: Sesuai Indeks berarti data sesuai indeks tersimpan, bukan pemeriksaan langsung yang menjamin file belum berubah. Pratinjau dan unduh yang berizin memeriksa identitas yang diketahui pada saat akses. Jangan memaksa verifikasi ketika provider tidak tersedia.

### 8.2 Penggantian versi

1. Buka detail registrasi lama, klik **Tinjau Versi / Pengganti → Periksa File Terbaru**.
2. Bandingkan File ID dan ETag lama dengan kandidat.
3. Periksa isi kandidat di Nextcloud dengan akses yang sah. Pastikan kandidat memang versi dari dokumen yang sama dan seluruh relasi serta metadata masih sesuai.
4. Masukkan alasan dan centang pernyataan pemeriksaan. Klik **Setujui sebagai versi baru**.
5. Periksa Riwayat Versi File, identitas, dan relasi setelah perubahan.

Jangan setujui jika kandidat adalah perjanjian/dokumen berbeda. Beri nama unik dan registrasikan secara terpisah melalui alur yang sesuai. Persetujuan versi file tidak secara otomatis memperbarui nomor perjanjian, tanggal atau persetujuan formal. Untuk perjanjian pengganti yang benar-benar baru, gunakan record baru dan alur pemilihan NDA utama.

### 8.3 Arsip dan pemulihan

Tombol **Hapus** pada file manager/detail, jika tersedia dan memenuhi syarat, memindahkan file ke **Arsip Terhapus** di Nextcloud; bukan hapus permanen. File yang masih memiliki relasi atau membutuhkan peninjauan dapat ditolak. Jangan melepas relasi hanya untuk memaksa pengarsipan. Selesaikan asosiasi perjanjian formal dan pilihan utama sesuai kewenangan terlebih dahulu.

Riwayat versi JUSTCTIS mencatat metadata identitas hingga 20 versi terakhir pada detail. Riwayat tersebut bukan backup isi file. Pemulihan isi lama memerlukan version history, trash, atau backup Nextcloud jika masih tersedia.

## 9. Kegiatan, kalender, dan impor

Kegiatan yang dicatat pada Kegiatan & Tim dapat ditampilkan pada Kalender. Isi judul, jenis kegiatan aktif dari Master Data, tanggal/jam, status dan informasi yang diketahui. Hubungkan stakeholder dan dokumen yang sesuai. Jangan menyamakan agenda terjadwal dengan bukti bahwa kegiatan sudah dilaksanakan.

### Tampilan kalender

Gunakan tombol Tahun, Bulan, atau Minggu. Mode Tahun menampilkan 12 kalender mini, jumlah kegiatan per bulan dan indikator status per tanggal. Klik judul bulan untuk membuka kalender bulanan, atau klik tanggal untuk membuka minggu terkait. Panah periode memindahkan tahun/bulan/minggu sesuai mode; Hari Ini kembali ke tanggal sekarang dalam mode yang dipilih. Filter jenis, status, PIC dan stakeholder berlaku pada ketiga mode. Total tahunan menghitung setiap ID kegiatan sekali; kegiatan lintas bulan dapat muncul pada beberapa bulan.

Legenda warna: biru/sian = Terjadwal, kuning = Berlangsung, hijau = Selesai, merah muda = Dibatalkan. Bingkai Hari ini mengikuti aksen tema, bukan status kegiatan. Warna tidak menentukan jenis kegiatan. Agenda lampau tidak otomatis berubah menjadi Selesai.

Sabtu dan Minggu ditandai merah dengan latar pastel. Hari libur nasional mengikuti daftar SKB tahunan Indonesia 2024–2027; cuti bersama memiliki bingkai putus-putus. Nama libur muncul pada mode Bulan/Minggu dan tooltip pada mode Tahun. Jika hari ini juga libur, bingkai aksen tema tetap terlihat. Warna status kegiatan, filter, impor dan jumlah agenda tidak berubah; libur bukan record kegiatan dan tidak menghalangi penjadwalan. Di luar tahun yang tersedia, hanya akhir pekan ditandai. Daftar bersifat lokal, bukan sinkronisasi otomatis, dan belum mencakup libur insidental/daerah/instansi. Lihat [sumber dan cakupan kalender libur](qa-calendar-holidays.md).

### Impor iCalendar (.ics)

1. Buka **Kalender → Import .ics** dan pilih file.
2. Klik **Pratinjau**. Periksa jumlah Siap, Duplikat/perlu diperiksa, Tidak valid, dan jenis kosong.
3. Gunakan filter tahun/jenis kosong; pilih agenda yang diperlukan. Jenis kegiatan disarankan dari metadata file/judul dan dicocokkan dengan Master Data aktif. Lengkapi jenis kosong secara individual atau massal.
4. Periksa status. Default Terjadwal, termasuk agenda lampau; ubah menjadi Selesai hanya jika pelaksanaan diketahui.
5. Pastikan semua agenda terpilih memiliki jenis aktif. Maksimum 1 MiB dan 500 agenda per file, 200 agenda per konfirmasi. Pilihan berlaku lintas halaman dan tahun.
6. Klik **Impor ... kegiatan terpilih**. Periksa daftar kegiatan dan Kalender setelah berhasil. Untuk batch selanjutnya, lakukan pratinjau ulang sesuai kebutuhan.

Pratinjau tidak menulis data. Impor menambah record, tidak menimpa kegiatan lama. UID dan kemungkinan duplikat tertentu diperiksa; jangan mengandalkan deteksi sempurna. Agenda berulang (RRULE), DURATION, zona waktu custom dan pembatalan ICS tertentu tidak didukung. PIC, peserta, stakeholder, metode dan URL tidak ditebak. Impor tidak mengirim undangan atau menyinkronkan kalender luar secara terus-menerus. Lihat [panduan teknis impor ICS](qa-calendar-ics-import.md).

## 10. Pemecahan masalah

| Gejala | Periksa | Tindakan |
| --- | --- | --- |
| NDA Aktif tetapi tidak dapat dipilih | Status dokumen masih Belum dikonfirmasi / Draft | Periksa naskah; set Final di Pusat Dokumen dan simpan |
| Final masih tidak dapat dipilih | Tanggal efektif, expiry, relasi, arsip, hak akses | Pastikan syarat bagian 6 terpenuhi; jangan ubah tanggal hanya untuk membuka pilihan |
| Pilihan NDA tidak tersimpan | Konfirmasi belum dicentang, pilihan sama, data berubah | Centang jika benar; muat ulang bila ada konflik, periksa pilihan terbaru |
| File NDA ada tetapi label Belum ada NDA | Belum ada metadata formal | Buka detail file dan isi metadata perjanjian, gunakan record lama bila sudah ada |
| Label Belum dipilih | Record formal ada, belum ditetapkan sebagai utama | Pilih NDA utama yang memenuhi syarat |
| Berlaku hingga tidak bisa diisi | Jenis masa berlaku bukan bertanggal | Pilih Memiliki tanggal berakhir jika sesuai naskah |
| Tombol Edit Metadata, Unduh atau unggah tidak ada | Role, konfigurasi, kategori, kondisi file | Hubungi administrator; jangan membuka akses tanpa persetujuan |
| File baru tidak muncul di pemilih | Indeks belum sinkron | Sinkronkan kategori di Pusat Dokumen, lalu Muat ulang daftar |
| Dokumen sudah terkait atau identitas konflik | Ada registrasi/riwayat existing | Gunakan relasi existing; perbaiki tautan, jangan registrasi ganda |
| File berubah, preview/download ditolak | File ID/ETag berbeda | Periksa kandidat dan tinjau versi; jangan mengabaikan peringatan |
| Preview lama atau timeout | Akses Nextcloud atau status file | Coba lagi; periksa konektivitas melalui administrator |
| Penghapusan dokumen dinonaktifkan | Masih ada hubungan atau file tidak memenuhi syarat | Periksa semua hubungan; jangan menghapus file langsung di cloud untuk menghindari aturan |
| Tombol impor ICS nonaktif | Jenis kegiatan kosong, pilihan melebihi batas, atau belum ada pilihan | Lengkapi jenis aktif dan batasi maksimal 200 agenda; ulangi pratinjau bila kedaluwarsa |

Saat melaporkan bug, sertakan commit aplikasi jika diketahui, nama menu, tindakan yang dilakukan, hasil yang diharapkan, hasil aktual, waktu WIB, dan pesan error. Redaksi data internal, identitas pribadi, isi dokumen, alamat sistem sensitif dan token sebelum berbagi log atau screenshot.

## 11. Checklist operasional

### Stakeholder baru

- [ ] Cari organisasi untuk menghindari duplikasi.
- [ ] Simpan identitas dan klasifikasi berdasarkan data resmi.
- [ ] Lengkapi progres implementasi sesuai catatan.
- [ ] Gunakan file existing jika ada; unggah sekali jika baru.
- [ ] Periksa relasi dokumen, metadata dan kegiatan.
- [ ] Jika terdapat NDA, isi metadata perjanjian di Pusat Dokumen.
- [ ] Konfirmasi Final berdasarkan naskah, lalu pilih NDA utama di profil.
- [ ] Periksa label pada daftar stakeholder.

### Peninjauan NDA berkala

- [ ] Filter Segera berakhir, Berakhir hari ini, Kedaluwarsa, Belum diketahui dan Belum dipilih.
- [ ] Periksa naskah dan ketentuan masa berlaku; jangan menebak tanggal.
- [ ] Koordinasikan tindak lanjut sesuai SOP yang berlaku.
- [ ] Jika perjanjian baru telah final dan berlaku, registrasikan lalu pilih sebagai NDA utama.
- [ ] Pastikan perjanjian lama tetap historis dan persetujuan tidak berubah tanpa proses yang sah.

### QA dan pelaporan

- [ ] Gunakan data sintetis dan akun dengan izin yang sesuai.
- [ ] Uji pengaitan file tanpa upload ulang, rename, relink, serta penggantian versi dengan file dummy.
- [ ] Uji pilihan Final, penolakan Draft, H-30, H0, kedaluwarsa dan tanpa batas waktu.
- [ ] Periksa tampilan light/dark/mobile dan konsistensi antar halaman.
- [ ] Jangan melakukan reset database atau mengubah sistem produksi saat memperbaiki kendala QA.

## 12. Batasan dan referensi teknis

Panduan ini berfokus pada operasional stakeholder, dokumen, NDA dan kalender. Bukan dokumentasi lengkap seluruh API, konfigurasi server, SOP, atau semua modul yang masih berkembang. Pemulihan upload yang gagal sebagian dan identitas historis belum lengkap masih memerlukan pemeriksaan; tidak ada jaminan pemulihan file yang telah hilang. Sinkronisasi/relink bergantung pada identitas dan izin, bukan kemiripan nama atau isi. Hasil HTTP 200 pada QA menunjukkan layanan berjalan, bukan bukti semua skenario bisnis telah diuji.

Referensi implementasi yang lebih spesifik:

- [Pemilihan NDA utama — aturan terbaru](qa-nda-primary-selection.md)
- [Metadata perjanjian NDA — tahap terdahulu](qa-nda-agreement-metadata.md): bagian lokasi form dan cakupan reminder digantikan oleh aturan pemilihan NDA utama terbaru.
- [Pengaitan dokumen existing](qa-stakeholder-document-picker.md)
- [Identitas dokumen dan penggantian versi](qa-document-identity-lifecycle.md): relasi NDA formal yang dahulu ditunda sudah ditambahkan pada tahap NDA.
- [Impor kalender](qa-calendar-ics-import.md)
- [Registrasi stakeholder](qa-stakeholder-create-to-profile.md)
- [Design system V3](justctis-design-system-v3.md)
- [Arsitektur baseline CTIS](ctis-management-final-v1.2/ARCHITECTURE.md)

Untuk deployment, gunakan panduan QA sesuai perubahan yang diterapkan. Migrasi metadata NDA dan NDA utama menggunakan skrip QA yang dijaga, backup dan rehearsal. Jangan melakukan reset database untuk deployment QA. Perubahan dokumentasi ini sendiri tidak memerlukan migrasi, build atau restart.
