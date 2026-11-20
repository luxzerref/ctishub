# QA — Stakeholder baru → profil → daftar → Dashboard

## Perubahan
Setelah `POST /api/v1/stakeholders` sukses, halaman daftar menutup form,
memuat ulang ringkasan/tabel, dan menampilkan pesan sukses dengan
**Lihat Profil** yang menggunakan `data.id` dari respons API. ID divalidasi
sebelum dijadikan URL. Nama stakeholder ditampilkan sebagai teks React.

Pesan tetap tersedia walau filter/pencarian yang aktif membuat stakeholder
baru tidak muncul dalam hasil tabel saat ini. Jika respons sukses tidak
memuat ID yang valid, tampilkan pesan sukses tanpa membuat URL palsu.
Tidak ada perubahan backend, schema Prisma, role/permission, atau definisi
status SOP.

## Checklist QA di port 3002 — data sintetis saja
1. Setelah CI dan review, merge PR ke `main`, update worktree QA dan build ulang.
   Jangan menyentuh port release 3001.
2. Login sebagai admin QA; buka **Stakeholder**, pasang filter yang
   tidak cocok dengan data baru (misalnya pencarian nama tertentu).
3. Klik **+ Tambah Stakeholder**, isi kode/nama unik sintetis,
   sektor aktif, jenis organisasi, PIC dan status yang valid. Simpan.
4. Pastikan pesan **Stakeholder berhasil dibuat** muncul dan tautan
   **Lihat Profil** membuka profil stakeholder yang baru, meskipun
   daftar sedang difilter.
5. Dari profil, klik **Kembali ke daftar stakeholder**; reset pencarian,
   pastikan stakeholder muncul tepat satu kali dan sektor sesuai pilihan.
6. Buka **Dashboard**; periksa total stakeholder dan agregasi per sektor
   mencerminkan satu entitas baru, sesuai hak baca akun yang dipakai.
7. Uji kode/nama duplikat: error ditampilkan; jangan munculkan pesan sukses.
8. Uji tombol **Tutup** pada pesan sukses dan pembukaan form baru:
   pemberitahuan lama hilang tanpa memengaruhi data.
9. Tidak ada input data nyata, perubahan SOP, mutasi role, migrasi,
   atau akses produksi.

## Batasan
Pemeriksaan manual perlu dilakukan oleh operator di QA.
Unit test hanya menguji validasi ID dan wiring UI, bukan transaksi database.
