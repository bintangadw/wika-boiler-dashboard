# Panduan deployment dashboard

Panduan ini untuk operator yang memperbarui service `dashboard` melalui MobaXterm. Jangan jalankan langkah produksi sebelum pengujian di lingkungan uji selesai.

## Tata letak server

| Komponen | Lokasi / nilai |
|---|---|
| Source dashboard | `~/boiler-monitoring/dashboard` |
| Compose dan `.env` produksi | `~/boiler-monitoring/jalur2` |
| Service | `dashboard` |
| Port server | `127.0.0.1:4001` |
| Port container | `4000` |
| PostgreSQL | `postgres-boiler:5432` |

## Variabel yang diperlukan

Isi nilai hanya di `.env` server. Jangan menaruh kredensial atau `JWT_SECRET` di source, image, ZIP, atau dokumen.

| Variabel | Kegunaan |
|---|---|
| `DB_HOST` | Host PostgreSQL internal |
| `DB_PORT` | Port PostgreSQL |
| `DB_USER` | Role aplikasi dashboard |
| `DB_PASSWORD` | Kata sandi role aplikasi |
| `DB_NAME` | Database PLC 1, yaitu Jalur 2 |
| `DB_NAME_JALUR5` | Database PLC 2, yaitu Jalur 5 |
| `JWT_SECRET` | Rahasia sesi; pertahankan nilai lama saat deployment |

Contoh nama database dapat dilihat di `.env.example`. Kedua nama database wajib terisi dan berbeda; backend menolak mulai jika konfigurasi tidak memenuhi syarat.

## Perubahan minimal Compose

Tambahkan `DB_NAME_JALUR5` ke `.env` di `~/boiler-monitoring/jalur2`. Jika service `dashboard` sudah membaca file `.env` yang sama melalui `env_file`, tidak ada perubahan Compose yang diperlukan.

Jika service memakai daftar `environment` eksplisit, tambahkan satu baris berikut tanpa mengubah port, volume, jaringan, atau service lain:

```yaml
environment:
  - DB_NAME_JALUR5=${DB_NAME_JALUR5:-boiler_db_jalur5}
```

Pertahankan binding berikut persis seperti konfigurasi yang berjalan:

```yaml
ports:
  - "127.0.0.1:4001:4000"
```

## Sebelum deployment

1. Masuk ke direktori Compose dan buat cadangan konfigurasi dengan nama bertanda waktu. Cadangan hanya untuk Compose dan `.env`; jangan menyalinnya ke source atau arsip yang dibagikan.
2. Catat tag image `dashboard` yang sedang berjalan, lalu beri tag rollback bertanda waktu pada image tersebut.
3. Perbarui source dashboard dari paket revisi, tanpa menimpa `.env` produksi dari komputer operator.
4. Di lingkungan uji, jalankan:

   ```bash
   npm ci
   npm run lint
   npm run build
   node --test backend/auth.test.js
   ```

5. Bangun image baru dan jalankan hanya untuk pengujian:

   ```bash
   docker build -t wika-boiler-dashboard:<tag-baru> ~/boiler-monitoring/dashboard
   ```

6. Pada image uji, verifikasi login, Jalur 2, Jalur 5, Overview, statistik, tarif, dan kedua PDF. Periksa header `X-Dashboard-PLC` pada respons API; respons HTTP 200 pada halaman utama saja tidak cukup.

## Deployment service dashboard

Setelah pengujian lulus, dari direktori Compose produksi:

```bash
docker compose build dashboard
docker compose up -d --no-deps dashboard
```

Perintah tersebut hanya memperbarui service dashboard. Jangan menjalankan pembuatan database, penghapusan volume, atau perubahan `JWT_SECRET`.

## Verifikasi cepat

1. Buka dashboard melalui tunnel yang biasa digunakan.
2. Login dengan akun dari database Jalur 2.
3. Buka Overview dan pastikan kedua kartu berasal dari database masing-masing.
4. Buka Monitoring Jalur 2 dan Jalur 5 secara bergantian; judul, waktu pembacaan, sensor, dan tarif harus berubah sesuai jalur.
5. Sebagai admin di lingkungan uji, simpan tarif hanya untuk Jalur 5 lalu periksa kembali tarif Jalur 2.
6. Unduh kedua laporan PDF sebagai admin dan pastikan judul serta nama file memuat jalur yang dipilih.
7. Jika satu database uji sengaja dimatikan hanya di lingkungan uji, jalur lain harus tetap tampil dan kartu yang terganggu menunjukkan keterangan database.

## Rollback

1. Kembalikan perubahan konfigurasi Compose/`.env` dari cadangan bila ada perubahan.
2. Arahkan service `dashboard` ke tag image lama yang sudah dicatat, atau beri tag lama tersebut kembali sebagai image aktif sesuai pola Compose yang dipakai.
3. Jalankan hanya service dashboard:

   ```bash
   docker compose up -d --no-deps dashboard
   ```

4. Ulangi verifikasi login dan kedua jalur.

Revisi aplikasi ini tidak memerlukan migrasi skema database. Jangan melakukan rollback database hanya untuk membalikkan deployment aplikasi, dan jangan menghapus volume PostgreSQL.
