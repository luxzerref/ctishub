# QA: Session lock otomatis saat permission dicabut

Skenario ini berlaku untuk JUSTCTIS HUB di **port QA 3002** dan
database `ctis_management_qa`. Jangan jalankan pada instance release
`ctishub-release-ui-v2` di port 3001.

## Perilaku yang diharapkan

- Jika sebuah role pengguna diubah, proses admin meningkatkan
  `sessionVersion` seluruh anggota role. API langsung menolak JWT lama.
- Semua halaman menggunakan satu endpoint aman yang hanya memeriksa
  `sessionVersion` dan `isActive`, tanpa permission khusus modul:
  `GET /api/v1/auth/session-status`.
- Selagi tab aktif, aplikasi memeriksa status pada mount dan tiap
  **10 detik**. Saat tab kembali mendapat fokus atau terlihat, pemeriksaan
  langsung dilakukan. Respons 401 dari API Administrasi yang menggunakan
  `apiRequest` juga memicu lock tanpa menunggu interval.
- Pada HTTP **401** terverifikasi, muncul dialog modal yang mengunci
  seluruh aplikasi. Tombol **Masuk kembali** melakukan sign out dan
  mengarah ke `/login?reason=access-changed`. Jika tidak ditekan, redirect
  berjalan otomatis setelah sekitar 4 detik.
- HTTP **403** dari modul yang tak berizin **bukan** sesi kedaluwarsa.
  Respons 429/5xx, PostgreSQL down, atau koneksi jaringan gagal tidak
  memicu logout otomatis.
- Halaman login menampilkan alasan sesi harus diperbarui. Header login
  tidak menampilkan identitas JWT lama.

## Uji manual QA

1. Login sebagai **QA Auditor** di browser A (port 3002).
   Pastikan role memiliki `administration:read`,
   `administration:audit-read`, dan sementara
   `administration:manage-master-data`.
2. Buka Master Data di browser A dan **biarkan tetap terbuka**,
   tanpa manual refresh.
3. Login sebagai Administrator di browser/profil B. Hilangkan
   `administration:manage-master-data` dari role QA Auditor, kemudian
   simpan. Jangan ubah sistem administrator.
4. Di browser A yang tetap aktif, tunggu pemeriksaan otomatis (biasanya
   kurang dari satu interval 10 detik). Pastikan **dialog kunci**
   muncul di atas semua menu. Tombol menu/form di belakang tidak dapat
   diklik atau difokuskan.
5. Tanpa menekan apa-apa, pastikan diarahkan ke login. Ulangi skenario
   bila perlu untuk uji tombol **Masuk kembali**.
6. Login ulang sebagai QA Auditor. Master Data tidak tampil;
   Audit Log tetap dapat dibuka.
7. Saat login ulang, `GET /api/v1/admin/sectors` harus memberi 403,
   bukan lock. `GET /api/v1/auth/session-status` harus memberi 200.
8. Ganti role lagi bila perlu, pastikan QA Auditor diakhiri sesi lamanya
   ketika versi berubah walaupun tetap memiliki Audit Log.

## Batasan

Polling **bukan push instan**: jika tab sedang aktif, deteksi dapat
membutuhkan hingga sekitar 10 detik ditambah latensi jaringan. Tab
latar belakang dicek segera ketika kembali aktif. Pembatasan server
tetap berlaku segera tanpa menunggu polling, sehingga request lama
tidak dapat mengubah Master Data setelah permission dicabut.

Jangan mematikan pembatasan API/sessionVersion demi tampilan.
