# WIKA Beton | Water Heater Jalur 2 dan Jalur 5

Satu aplikasi dashboard melayani dua database PostgreSQL. Akun login dibaca dari database Jalur 2 dan dipakai bersama untuk kedua jalur. Pemilihan jalur menentukan database untuk pembacaan sensor, tarif, grafik, dan laporan.

| Rute UI | PLC | Jalur | Gateway | Database |
|---|---|---|---|---|
| `/dashboard/overview` | Semua | 2 dan 5 | - | Kedua database |
| `/dashboard/plc1` | PLC 1 | 2 | `192.168.2.100` | `DB_NAME` (`boiler_db`) |
| `/dashboard/plc2` | PLC 2 | 5 | `192.168.2.101` | `DB_NAME_JALUR5` (`boiler_db_jalur5`) |

Backend memakai dua `pg.Pool` yang dibuat saat proses mulai. Browser hanya mengirim ID tetap `plc1` atau `plc2`; IP gateway tetap ada di konfigurasi UI untuk identifikasi, tetapi tidak dikirim sebagai selector database. Backend mengembalikan header `X-Dashboard-PLC` dan frontend menolak respons yang tidak cocok. Tabel per jalur tidak memiliki kolom `plc_ip` atau `jalur_id`.

## Konfigurasi

Variabel yang diperlukan tercantum di `.env.example`. Jangan memasukkan nilai kredensial atau `JWT_SECRET` ke repositori, image, atau ZIP. Backend menolak mulai jika `DB_NAME` dan `DB_NAME_JALUR5` kosong atau sama.

Pengembangan lokal:

```bash
npm ci
npm run dev
```

Vite mem-proxy `/api` ke `http://127.0.0.1:4000`. Backend wajib berjalan untuk login dan data dashboard. Halaman produksi memakai origin yang sama dengan Express.

## Akses

Semua halaman dashboard memerlukan login akun. Pengguna biasa dapat membaca monitoring, Overview, statistik, tarif, dan efisiensi untuk kedua jalur. Mengubah tarif dan mengakses data laporan PDF membutuhkan akun admin dari database Jalur 2. Tidak ada sesi tamu; token tamu dari versi sebelumnya ditolak.

Panduan visual dashboard: [DESIGN.md](DESIGN.md). Font IBM Plex Sans disajikan lokal melalui Fontsource (SIL Open Font License 1.1). Ikon Lucide React menggunakan lisensi ISC dengan atribusi Feather (MIT).

## Pengujian dan deployment

```bash
npm run lint
npm run build
node --test backend/auth.test.js
```

Kontrak API: [backend/openapi.yaml](backend/openapi.yaml). Panduan Docker, deployment service `dashboard`, verifikasi, dan rollback: [DEPLOYMENT.md](DEPLOYMENT.md). Hasil pemeriksaan dan batasan pengujian dicatat di [DASHBOARD-REVIEW.md](DASHBOARD-REVIEW.md).
