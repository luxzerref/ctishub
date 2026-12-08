# Kalender — Import iCalendar (.ics), QA

- Upload file .ics di /calendar (maksimal 1 MiB, 100 VEVENT); pilih jenis aktif dari Master Data.
- Preview tidak menulis database; pilih agenda yang siap, kemudian konfirmasi. Token 20 menit mengikat aktor, file, jenis dan status validasi; perubahan duplikat membutuhkan preview ulang.
- Hak akses: activities:read, activities:create, activities:import. Penulisan menggunakan CTIS_IMPORT_WRITES_ENABLED seperti impor XLSX; semua kegiatan terpilih ditulis dalam transaksi Serializable bersama audit log.
- Mapping: SUMMARY -> title, DTSTART/DTEND -> startsAt/endsAt, DESCRIPTION -> description, LOCATION -> location, jenis dipilih operator, status SCHEDULED; PIC/metode/meeting URL/stakeholder tidak ditebak. UID di-hash menjadi importCode; UID atau judul dan waktu mulai yang sudah ada (termasuk arsip) dilewati, bukan ditimpa.
- UTC, zona IANA yang didukung ICU, waktu tanpa TZID (diasumsikan WIB), DATE seharian (rentang WIB, akhir eksklusif) didukung. Tidak menginterpretasikan definisi VTIMEZONE custom; agenda berulang, DURATION, DST ambigu/tidak ada, UID ganda dan pembatalan ditandai tidak valid. Attachment, alarm, URL dan peserta tidak diambil maupun diproses. Tidak mengirim undangan.
- Tidak ada migrasi schema, dependency baru, perubahan jadwal lama, atau integrasi layanan kalender eksternal.

QA: uji file UTF-8 dari Google Calendar/Outlook yang berisi agenda tunggal, tanggal seharian, duplikat, dan agenda berulang; pastikan hanya pilihan valid disimpan, ulangi preview file sama, cek Calendar + daftar Kegiatan dan Audit Log. Uji role tanpa izin import/create, Light/Dark dan mobile, impor nonaktif, token kedaluwarsa/perubahan file, dan benturan impor. Gunakan data QA non-sensitif.
