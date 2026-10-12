# Formulir Keputusan INT-001 — Aktivasi Integrasi CTIS

**Ini adalah template perencanaan, bukan persetujuan otomatis. Jangan tuliskan token/password/IP internal sensitif di formulir AI/chat.**

| Pertanyaan | Isi pemilik sistem / hasil verifikasi |
|---|---|
| Nama provider | OpenCTI / MISP / Telegram / Discord / Grafana / lainnya |
| Pemilik layanan & approver | (jabatan atau kelompok, tanpa data identifikasi personal yang tidak diperlukan) |
| Tujuan integrasi | (read-only data / notifikasi / write back / inbound) |
| Versi sistem target | (mis. OpenCTI 6.9.x; isi sesuai hasil cek) |
| Data field yang digunakan | nama field + klasifikasi + tujuan |
| Data boleh keluar ke provider? | Ya/Tidak + dasar kebijakan dan jenis data yang diizinkan |
| TLP/klasifikasi/retention | aturan spesifik organisasi, bukan default asumsi |
| Jaringan/egress | network path & proxy approved; dokumen teknis privat terpisah |
| Metode autentikasi | akun layanan scoping; simpan credential hanya di secret store |
| PIC & reviewer keamanan | jabatan/fungsi yang memberikan persetujuan |
| SLA / frekuensi | saat perubahan, polling interval, harian, manual |
| Dry-run/test | test instance/channel dengan data sintetis |
| Mekanisme penghentian | feature flag disable, revoke token, rollback sync |
| Hasil test & tanggal persetujuan | bukti UAT yang tersimpan di arsip berizin |

**Default sebelum ditandatangani:** `enabled=false`, notifikasi eksternal disabled, write-back disabled. Deployment VM tetap privat.
