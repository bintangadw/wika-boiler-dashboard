# Hasil verifikasi dashboard Jalur 2 dan Jalur 5

## Revisi dua database

- PASS dependensi: `npm ci` pada salinan bersih sementara selesai (393 paket). `npm ci` langsung di checkout sempat gagal menghapus berkas native yang sedang dipakai server pengembangan, sehingga verifikasi bersih dijalankan di folder sementara.
- PASS `npm run lint`, `npm run build`, `node --test backend/auth.test.js`, dan validasi `backend/openapi.yaml`. Build masih memberi peringatan ukuran chunk utama yang sudah ada.
- PASS integrasi PostgreSQL 18 sementara dengan dua database tanpa kolom `plc_ip`: suhu mentah 1101 tampil 110,1 °C pada Jalur 2 dan 394 tampil 39,4 °C pada Jalur 5; histori, nilai meter, dan kedua laporan terpisah. Login membaca `users` hanya dari database Jalur 2.
- PASS tarif: Jalur 5 yang awalnya NULL dapat diisi admin melalui UI tanpa mengubah tarif Jalur 2; biaya dan penghematan dihitung dari nilai mentah sebelum pembulatan. Pengguna biasa tetap ditolak pada penyimpanan tarif dan laporan admin dalam tes backend.
- PASS browser: Overview menampilkan kedua jalur, dropdown dan rute langsung, refresh, Back/Forward, keyboard, perpindahan cepat dengan respons Jalur 5 yang diperlambat, kedua PDF Jalur 5. Saat tabel sensor uji Jalur 5 diganti namanya, Jalur 2 tetap tampil dan kartu Jalur 5 menunjukkan database tidak dapat diakses; tidak ada data jalur lain yang tertukar.
- PASS penghapusan debug/guest: `?debug=true` berhenti di login tanpa banner simulasi, token tamu lama diabaikan, tombol Langsung ke Dashboard tidak tersedia, dan login akun tetap masuk dashboard. Tes backend memeriksa endpoint tamu tidak menerbitkan token serta JWT guest lama ditolak `401`.
- BELUM DIJALANKAN: build dan menjalankan image Docker, karena perintah `docker` tidak tersedia pada komputer pengujian. Dockerfile hanya diperiksa strukturnya. Pengujian pada PostgreSQL 17, PLC/Node-RED fisik, dan server produksi juga belum dilakukan; hasil ini adalah bukti untuk staging, bukan pernyataan siap produksi.

Reproduksi integrasi lokal memerlukan PostgreSQL sementara dengan dua database `boiler_db` dan `boiler_db_jalur5`, lalu menjalankan tes di atas melalui skrip uji operator. Reproduksi Docker di staging: `docker build -t wika-boiler-dashboard:<tag> .`, jalankan image dengan variabel dari `.env.example` tanpa kredensial di source, lalu verifikasi login, header `X-Dashboard-PLC`, kedua jalur, tarif, dan PDF.

### Security compliance

| endpoint | owasp_categories | status | findings (category, severity, issue) | exploit_scenario | required_fix | required_tests |
|---|---|---|---|---|---|---|
| GET /api/live, /api/history, /api/settings | API1, API2, API3, API4, API8, API10 | needs_review | API1 medium: pembaca dashboard yang sah dapat membaca kedua jalur; kebijakan jaringan lokasi belum diverifikasi. | Pihak yang menjangkau layanan tamu dapat membaca data kedua jalur. | Pertahankan pembatasan jaringan internal dan verifikasi kebijakan akses di staging. | PASS: tanpa token 401; ID asing/ganda dan `plc_ip` 400 sebelum kueri; header `X-Dashboard-PLC` cocok; database tujuan gagal memberi 503 untuk jalur itu saja. |
| POST /api/settings | API1, API3, API5, API6 | needs_review | API6 medium: penyimpanan tarif bersamaan dapat saling menimpa karena belum ada kontrol versi. | Admin yang membuka formulir lama menimpa nilai baru. | Pertimbangkan kontrol versi bila banyak admin aktif bersamaan. | PASS: hanya admin; ID eksplisit wajib; jalur lain tidak berubah; baris hilang 409. Uji konflik perubahan di staging bila kontrol versi ditambahkan. |
| GET /api/log, /api/daily-efficiency-log | API1, API4, API5, API6 | needs_review | API4 medium: batas rentang, jumlah baris, dan frekuensi sudah ada, tetapi beban produksi belum diukur. | Ekspor panjang mencapai batas waktu SQL. | Verifikasi indeks, durasi kueri, dan batas ekspor di staging PostgreSQL 17. | PASS: nonadmin 403; rentang terbalik/tidak sah/berlebih 400; isolasi per database. Uji beban di staging. |
| POST /api/login | API2, API8 | needs_review | API2 high: deployment lama dapat memakai HTTP dan sesi akun tersimpan di localStorage. | Kredensial atau token terpapar pada jaringan yang tidak aman. | Gunakan TLS pada jalur produksi dan rencanakan rotasi/pencabutan sesi akun. | PASS lokal: akun hanya dari database Jalur 2; token kedaluwarsa/salah klaim ditolak. Verifikasi TLS dan header di staging. |

| spec | categories | status | findings (category, severity, issue) | risk | required_fix | required_tests |
|---|---|---|---|---|---|---|
| backend/openapi.yaml 1.3.0 | API9, OAS01–05, OAS07, OAS08, OAS10 | needs_review | OAS10 medium: kontrak diperbarui untuk dua database dan skema ekspor, tetapi belum ada pemeriksaan drift otomatis di CI. | Implementasi dan kontrak dapat berbeda pada perubahan berikutnya. | Tambahkan pemeriksaan kontrak di CI/staging. | Validasi struktur lulus; integrasi PostgreSQL dan tes backend memeriksa parameter, header, dan respons per jalur. |

## Arsip: mode debug Vite (sudah dihapus)

Catatan berikut adalah hasil pengujian sebelum mode simulasi dihapus dan bukan lagi jalur akses yang tersedia.

- PASS (arsip): Edge menampilkan penanda simulasi, pembacaan berubah, 10 heater, biaya dan alarm. Navigasi Monitoring, Statistik, sembilan rentang dan Keluar berfungsi tanpa panggilan API maupun error browser. Build dan lint lulus.

### Security compliance

| endpoint | owasp_categories | status | findings |
|---|---|---|---|
| `/?debug=true` (frontend Vite) | API2, API5, API8, API10 | compliant | Tidak ada temuan baru dalam lingkup simulasi. Dengan sesi admin tersimpan, simulasi tetap hanya-baca dan tidak mengubah sesi. Build produksi tanpa sesi menampilkan login meski parameter debug aktif. Uji `backend/guest.test.js` untuk token dan otorisasi lulus. |

## UI

Build produksi diuji dengan Edge melalui Playwright. Respons HTTP disimulasikan di browser, termasuk peran admin dan pengguna biasa. Tidak ada penulisan ke database operasional.

- PASS R-02, R-04, R-06: label Indonesia, ikon instrumen dan IBM Plex Sans lokal. Tidak ada emoji, animasi alarm, atau teks berjalan.
- PASS R-03: lebar 320, 360, 390, 540, 601, 768, 801, 1024, 1061, 1280, 1440 px. Lebar dokumen, panel, indikator dan formulir tidak melampaui ruang yang tersedia.
- PASS R-17, R-18, R-23, R-36, R-38: logo WIKA yang ada, nilai dan jejak berasal dari respons API. Data yang hilang tidak ditampilkan sebagai mesin mati.
- PASS R-24, R-26: Monitoring dan Statistik berpindah halaman, Keluar membuka login dan membersihkan token. Pengguna biasa tidak melihat pengaturan dan unduh PDF.
- PASS R-25, R-34: tema industrial gelap tunggal. Teks utama #f1f5f9, sekunder #a6b8cf dan status #34d399, #f87171, #fbbf24 di atas #131e30. Status disertai teks.
- PASS R-27: data kosong, mesin mati, koneksi gagal (503), pemulihan, level kritis, tekanan 2,3 bar dan alarm pompa diuji. Grafik kosong dan respons cacat memunculkan petunjuk atau Coba lagi.
- PASS R-32: tombol Atur biaya bisa difokuskan, Enter membuka dialog, Escape dan Tutup menutupnya. Indikator fokus tersedia.
- PASS R-35: tarif negatif diblokir, respons 403 menampilkan penolakan, penyimpanan berhasil memperbarui tampilan. Filter global dan kelima filter grafik berubah, tooltip muncul. Kedua formulir menolak tanggal terbalik dan menghasilkan unduhan PDF pada rentang valid.
- PASS C-1 sampai C-5: hierarki sensor, alarm dan efisiensi dijelaskan di DESIGN.md. Tidak ada pengecualian JavaScript saat pengujian. HTTP 403 dan 503 sengaja disimulasikan. Build dan lint lulus. Vite masih memberi peringatan ukuran berkas utama.

## Arsip: akses tamu sebelum pemilihan PLC

- PASS R-03, R-25, R-32: halaman login dan header tamu diuji pada 320, 390, 768, 801, 1024 dan 1440 px. Tidak ada overflow horizontal. Tombol tamu dapat diaktifkan dengan Enter.
- PASS R-24, R-26, R-27, R-35: Edge menjalankan build produksi dan server Express lokal dengan pengganti PostgreSQL. Form kosong diblokir, login salah menampilkan kesalahan, tombol tamu membuka Monitoring tanpa kredensial, biaya tampil, refresh mempertahankan sesi, Statistik menampilkan grafik. Keluar dan sesi tidak valid kembali ke login. Login admin memunculkan kontrol tarif dan unduhan. Tidak ada exception JavaScript.
- PASS pengujian API `node --test backend/guest.test.js`: pembatasan sesi diuji melalui HTTP tanpa koneksi database asli. Build, lint dan validasi struktur `backend/openapi.yaml` lulus.

## Security compliance

| endpoint | owasp_categories | status | findings (category, severity, issue) | exploit_scenario | required_fix | required_tests |
|---|---|---|---|---|---|---|
| POST /api/v1/guest | API2, API3, API4, API5 | needs_review | API8 medium: siapa pun yang menjangkau server dapat meminta akses baca, sesuai fitur tamu. | Sensor dan tarif terbaca di luar lokasi bila server terbuka ke internet. | Batasi jaringan ke ruang lingkup pembaca yang diizinkan. | PASS: input peran, kueri, badan terlalu besar dan permintaan ke-11 ditolak. Verifikasi batas jaringan di lingkungan tujuan. |
| POST /api/login, sesi dashboard | API2, API8 | needs_review | API2 high: konfigurasi lama mendukung HTTP dan menyimpan sesi akun di localStorage. Token lama tidak memuat klaim baru. | Token yang bocor berlaku sampai kedaluwarsa. | Gunakan TLS di deployment, rencanakan rotasi dan pencabutan sesi akun. Masuk ulang setelah pembaruan. | PASS: token kedaluwarsa, issuer, audience dan scope salah ditolak. Verifikasi HTTPS, header produksi dan origin asing. |
| GET /api/live, /api/history, /api/settings | API2, API3, API4, API10 | needs_review | API4 medium: batas per IP dapat terbagi antar monitor di balik proxy. | Banyak monitor dapat mencapai batas bersama. | Ukur jumlah layar dan verifikasi IP di proxy. | PASS: token wajib, data baca dapat diakses tamu, rentang salah ditolak. Uji batas dan waktu SQL di staging. |
| POST /api/settings | API3, API5, API6 | needs_review | API6 medium: penyimpanan mengganti tarif global tanpa pemeriksaan versi. | Pembaruan bersamaan dapat saling menimpa. | Terapkan kontrol versi jika ada beberapa admin aktif. | PASS: tamu dan pengguna biasa 403 sebelum kueri, admin 200, nilai negatif dan kolom tambahan 400. Uji konflik perubahan. |
| GET /api/log dan /api/daily-efficiency-log | API4, API5, API6 | non_compliant | API4 high: belum ada batas rentang dan jumlah baris laporan admin. | Ekspor besar membebani layanan. | Batasi rentang, validasi tanggal dan terapkan paginasi. | PASS: tamu dan pengguna biasa 403 sebelum kueri, admin 200. Tambahkan kasus tanggal terbalik dan ekspor terlalu besar. |

| spec | categories | status | findings (category, severity, issue) | risk | required_fix | required_tests |
|---|---|---|---|---|---|---|
| backend/openapi.yaml | API9, OAS01–05, OAS07–08, OAS10 | needs_review | OAS10 medium: rute lama belum berversi di URL, respons PDF dan kesalahan lama hanya dideskripsikan, validasi tanggal server belum setara skema. | Perbedaan implementasi dan kontrak. | Lengkapi skema dan uji kontrak otomatis sebelum migrasi versi. | PASS: validasi OpenAPI 3.1. Uji drift respons dan tanggal invalid di staging. |

## Arsip: tinjauan sebelum penambahan akses tamu

Temuan awal berikut merupakan catatan historis. Status terkini ada di atas.

| endpoint | owasp_categories | status | findings (category, severity, issue) | exploit_scenario | required_fix | required_tests |
|---|---|---|---|---|---|---|
| GET /api/history | API2, API4 | non_compliant | API2 critical: rute belum memakai verifyToken. API4 high: tidak ada pembatas laju kueri riwayat. | Riwayat sensor dapat terbaca tanpa sesi. | Wajibkan verifikasi sesi dan batasi kueri per akun. | Tanpa token, token kedaluwarsa dan token salah harus 401. Rentang di luar daftar harus 400, batas laju menghasilkan 429. |
| POST /api/login dan semua rute ber-token | API2, API8 | non_compliant | API2 high: pemeriksaan penerbit, audiens, masa berlaku wajib dan cakupan token belum lengkap. HTTP masih dipakai untuk login. API8 medium: konfigurasi header keamanan dan respons kesalahan umum perlu verifikasi. | Sesi berpotensi salah konteks atau kredensial terpapar di jaringan. | Terapkan HTTPS menyeluruh, terbitkan dan validasi klaim wajib, tetapkan algoritma, batasi origin, header keamanan dan respons kesalahan. | Tolak klaim salah, token tanpa masa berlaku, origin asing, koneksi non-TLS dan respons debug. |
| GET /api/live | API3, API4 | non_compliant | API3 high: server mengembalikan semua kolom pembacaan. API4 high: pembatas laju dan batas waktu SQL belum eksplisit. | Kolom internal baru dapat ikut terkirim. | Pilih hanya kolom dashboard, batasi laju dan waktu kueri. | Kolom internal harus absen; periksa timeout dan 429 tanpa mengganggu polling normal. |
| GET dan POST /api/settings | API3, API4, API5, API6 | needs_review | API3 high: dua kolom dipilih eksplisit tetapi nilai tarif belum divalidasi pada server. API4/API6 medium: batas laju pembaruan dan proteksi pengiriman ulang belum eksplisit. | Nilai di luar domain bisa mengubah ringkasan biaya. | Validasi tipe dan rentang server, tolak kolom tambahan, batasi laju dan cegah penimpaan oleh versi lama. Pertahankan requireAdmin pada POST. | Nonadmin POST harus 403. Tolak nilai negatif, kolom tambahan, badan terlalu besar dan perubahan dengan versi lama. |
| GET /api/log dan GET /api/daily-efficiency-log | API4, API5, API6 | non_compliant | API4 high: rentang, jumlah baris dan waktu kueri belum dibatasi. API6 medium: ekspor berulang belum dibatasi. | Ekspor besar membebani server. | Batasi tanggal, jumlah baris, durasi kueri dan frekuensi per akun. Pertahankan requireAdmin. | Nonadmin harus 403, urutan tanggal salah 400, kuota terlampaui 429. |
| Klien dashboard | API10 | needs_review | API10 medium: format respons, angka dan timeout ditangani di klien; batas ukuran respons bergantung pada server. | Respons besar menghabiskan memori browser. | Batasi ukuran respons server dan validasi kontrak pada batas layanan. | Respons cacat, kosong, terlalu besar dan timeout tidak boleh menghasilkan angka palsu. |
| Seluruh rute dashboard | API9 | non_compliant | API9 medium: kontrak OpenAPI berversi, penanggung jawab dan siklus hidup belum tercatat di proyek. | Kontrak klien dan server bisa berbeda. | Dokumentasikan versi, pemilik, cakupan, skema input/output, batas, peran dan respons kesalahan di OpenAPI. | Bandingkan daftar rute aktual dan spesifikasi, tolak rute tanpa dokumentasi dan rute usang. |
