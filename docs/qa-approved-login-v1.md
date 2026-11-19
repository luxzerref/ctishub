# Implementasi login full-screen JUSTCTIS HUB v1.0

Mengacu pada mockup final yang telah di-ACC: desain split-screen, identitas
JUSTCTIS HUB **v1.0**, hero bertuliskan **Justified & Targeted Cyber Threat
Information Sharing**, dan formulir login mandiri.

## UI yang dipertahankan

- Panel kiri: logo CTIS resmi proyek, teks JUSTCTIS HUB, v1.0,
  perluasan akronim, ringkasan platform, ilustrasi kota neon.
- Panel kanan: judul **Masuk ke JUSTCTIS HUB**, input Email dan Kata Sandi,
  toggle tampilkan kata sandi, tombol Masuk, serta notice:
  **Akses terbatas khusus personil tim Cyber Threat Intelligence (CTI)
  Direktorat Deteksi Ancaman Siber**.
- Footer: JUSTCTIS HUB v1.0 | CTIS Integrated Workspace; © 2026 CTIS.
- **Tidak ada** subtitle di bawah judul login, fitur reset/lupa sandi,
  ataupun empat ikon modul di panel kiri.
- Pada `/login`, tidak ada sidebar, topbar, breadcrumbs atau menu
  aplikasi. Setelah login, seluruh workspace tetap menggunakan shell lama.
- Tetap menampilkan pesan session expiry pada
  `/login?reason=access-changed`, tanpa kembali menampilkan nama akun lama.

## Keamanan dan perilaku

Form tetap menggunakan `signIn("credentials", { redirect:false })`
NextAuth yang sudah tersedia. Tidak ada perubahan database,
migrasi Prisma, role, permission, `sessionVersion`, auth secret,
rate limit, maupun endpoint login.

Jika email/password salah, error tetap disampaikan tanpa membocorkan akun.
Input password tersembunyi secara default dan dapat ditampilkan
melalui tombol berlabel aksesibel.

## Pemasangan dan pengecekan QA

1. Jangan sentuh proses release yang berjalan di port **3001**
   (`ctishub-release-ui-v2`).
2. Hentikan **hanya** proses QA Next.js pada port **3002** dari terminal
   yang menjalankannya.
3. Di `~/ctishub-masterdata-qa`, periksa `git status --short`,
   `git fetch origin main`, dan `git merge --ff-only origin/main`
   hanya bila tidak ada perubahan lokal yang perlu diselamatkan.
4. Jalankan `NODE_ENV=production npm run build`, lalu
   `./node_modules/.bin/next start -H 127.0.0.1 -p 3002`.
5. Dari laptop, SSH tunnel `ssh -N -L 3002:127.0.0.1:3002 misp@10.12.10.76`.
   Buka `http://localhost:3002/login`.

Verifikasi:
- Layar lebar menampilkan dua panel tanpa chrome aplikasi.
- Lebar kecil menumpuk hero di atas form; tidak ada overflow horizontal.
- Login Administrator QA berhasil, mengakses `/admin`.
- Kredensial keliru menghasilkan error tanpa me-refresh halaman.
- Toggle password bisa dioperasikan dengan keyboard dan pembaca layar.
- Setelah pencabutan role, modal session lock tetap berjalan, lalu login
  menampilkan pesan sesi berakhir.
- Halaman selain `/login` tidak berubah tata letaknya.
