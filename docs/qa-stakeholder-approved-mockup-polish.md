# QA PR-G — Stakeholder Approved Mockup Polish

## Lingkup
- Tombol Tambah dan Import kini memakai ikon umum dengan hierarki hijau/indigo. Hak akses tetap dibatasi permission yang ada.
- Kartu total Stakeholder dan empat ringkasan status lebih ringkas; ikon gedung hanya dekorasi.
- Distribusi sektor menampilkan satu bar horizontal proporsional dan legenda berwarna berdasarkan **jumlah dari API**, bukan angka contoh mockup.
- Grafik masih dapat expand/collapse dan menggunakan penanda sektor yang stabil.
- Tabel memiliki heading ikon users dan pagination bernomor. Backend paging/filter/sort tetap sama (20 per halaman).
- Tabel/profil tetap menggunakan fallback monogram. Logo resmi memerlukan backend storage dan tercatat di Issue #30.

## QA port 3002
1. Setelah CI dan review hijau, merge main dan perbarui worktree QA; jangan sentuh 3001.
2. Cek tombol Tambah dan Import: ikon + / unggah, hover, disabled, keyboard, dan permission tetap benar.
3. Periksa jumlah total/status dari API yang sebenarnya, jangan menganggap mockup sebagai data. Filter mengubah angka sesuai kontrak API.
4. Verifikasi bar sektor dan angka legenda: total proporsi 100% dari data nonzero, sektor dengan 0 tetap dapat dilihat pada legenda.
5. Coba jumlah sektor nol, satu dan banyak (data sintetis) serta tombol collapse grafik. Tidak ada division by zero atau overflow.
6. Verifikasi pager bernomor: Halaman 1, tengah, terakhir, previous/next disabled di batas, dan filter yang reset halaman.
7. Cek header/tabel pada tema light/dark dan viewport 1440,1024,768,390; tanpa garis terpotong/overlap.
8. Pastikan format instansi tetap dua baris, ikon arsip tetap **soft archive**, dan logo tiruan tidak dimasukkan.

## Batas
Tidak ada migrasi, pengubahan API, data contoh buatan, izin baru, atau deployment production.
