# QUESTBOARD OPS - Retro Cosmic SaaS Dashboard

Template frontend HTML/CSS/JavaScript dengan tampilan **pixel grid**, palet **dark soft pastel cosmic**, dan struktur dashboard SaaS/HUD. Dibuat sebagai implementasi HTML yang dapat dipakai dan dimodifikasi, bukan screenshot ataupun clone kode website referensi.

## Cara menjalankan

**Paling mudah:** buka `questboard-cosmic-standalone.html` dengan Chrome/Edge/Firefox. File ini memuat CSS, JavaScript, dan ilustrasi SVG secara embedded, jadi tidak membutuhkan web server atau instalasi.

**Untuk pengembangan:** ekstrak arsip ZIP, lalu buka `index.html` dalam folder `questboard-cosmic-html/`. Untuk hosting di Netlify, Cloudflare Pages, GitHub Pages, atau static hosting lainnya, unggah isi folder tersebut. Struktur source:

```
questboard-cosmic-html/
  index.html
  styles.css
  app.js
  README.md
  assets/
    cosmic-city.svg
    sidebar-world.svg
    system-map.svg
    avatar-1.svg ... avatar-8.svg
```

## Fitur interaktif

- Navigasi 8 modul: Overview, Analytics, Projects, Tasks, Team, Security Ops, Reports, Settings.
- Tambah proyek dan tugas melalui dialog; ubah status tugas dan filter menurut proyek/status/pencarian.
- Tambah anggota tim dalam mode demo; tidak mengirim email sungguhan.
- Grafik SVG dengan rentang 7/14/30 hari dan filter proyek; **angka dan seri grafik hanya data contoh**.
- Global search dan quick navigation dengan `Ctrl+K` (atau `Cmd+K` di Mac).
- Security Ops, notifikasi, dan acknowledge alerts dengan **data simulasi**, bukan telemetry live.
- Unduh laporan tasks/projects/team sebagai CSV.
- Toggle pixel grid dan transisi; reset demo data.
- Data tugas, proyek, team, dan preferensi disimpan secara lokal menggunakan `localStorage` (jika browser mengizinkan).
- Responsive untuk desktop dan mobile (menu drawer dan grafik yang bisa digeser).

## Ubah tema

Semua warna utama ada di bagian paling atas file `styles.css`, misalnya:

```
--bg:#090b21;
--panel:#111630;
--purple:#b391ff;
--pink:#f28fd5;
--mint:#aaf68c;
--cyan:#79daec;
```

Data demo terpusat dalam konstanta `SEED_PROJECTS`, `SEED_TASKS`, `SEED_PEOPLE`, `SEED_ALERTS`, dan `SEED_ACTIVITY` pada `app.js`. Ilustrasi pixel-art terpisah dalam format SVG yang bisa dimodifikasi.

## Batasan & lisensi aset

Ini **prototype frontend**, bukan layanan SaaS siap produksi. Tidak ada autentikasi, database, backend, API nyata, billing, ataupun SOC real-time. Jangan masukkan data rahasia/nyata ke dalam demo ini. Seluruh angka telemetry dan feed adalah simulasi.

UI mengambil inspirasi umum dari gaya pixel-art MtPix Studio dan pola dashboard HUD mtcyper. Implementasi dan semua SVG visual dalam paket dibuat untuk prototype ini, **tidak menyalin aset proprietary dari website referensi**. Google Fonts digunakan sebagai dependensi font opsional jika tersedia koneksi internet; tersedia font fallback bila offline.
