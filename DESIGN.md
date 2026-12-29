# Water Heater Jalur 2 dan Jalur 5

Dashboard monitoring untuk operator WIKA Beton dengan tampilan kaca biru versi awal. ENERGY 2 / RHYTHM 2 / MOTION 1.

- Gradasi biru lama (#0A1128, #1E3A8A, #1E40AF, #0C2461, #030712) dan dua sumber cahaya lembut mengembalikan warna asli. Sesuai permintaan, navbar mengambang dan kartu transparan memakai kembali garis putih, sorotan dalam, dan radius 24 px. Lapisan blur bersama di belakang kartu menghindari pemrosesan ulang efek per kartu saat sensor berubah.
- Teks #F1F5F9 dan IBM Plex Sans dengan angka tabular menjaga posisi angka saat nilai berubah. Teks dasar 16 px, keterangan 14 px dan angka sensor hingga 48 px.
- Ikon oranye, biru, sian dan kuning membedakan suhu, tekanan, air dan energi. Hijau menandai aktif atau hemat, merah untuk alarm atau selisih negatif. Status selalu punya label.
- Urutan baca: status dan alarm, sensor, perangkat, biaya. Panel sensor sejajar untuk pemindaian cepat. Indikator H01–H10 mengikuti urutan kanal, tanpa bentuk sakelar. Grafik statistik dipisahkan per satuan.
- Spasi kelipatan 4 px: 8 px di dalam indikator, 16 px antarperangkat, 24 px antarkelompok. Kontrol minimum 44 px. Perubahan warna saat hover menandakan kontrol yang bisa dioperasikan.
- Logo lokal mengidentifikasi pabrik. Ikon alat dari Lucide membantu membedakan instrumen. Grafik mini hanya memakai sampel yang diterima, tanpa data pengisi.
- Halaman masuk memakai panel solid dengan login akun sebagai satu-satunya jalan masuk dashboard. Label status di header hanya menunjukkan status sistem, bukan mode tamu.
- Overview membandingkan dua kartu Jalur 2 dan Jalur 5 dengan status serta waktu pembacaan masing-masing. Kegagalan satu kartu tidak menimpa kartu lainnya.
- React 19.2.8, Tailwind CSS 4, Lucide React 1.31.0, Recharts 3.10.1, Fontsource IBM Plex Sans 6.0.1.
