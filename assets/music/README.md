# Soundtrack latar

Taruh berkas musik Anda **di folder ini**. Belum ada satu pun berkas di sini, jadi
situs saat ini tidak menampilkan tombol musik dan tidak memuat audio apa pun.

## Cara menaruh

### Cara 1 — lewat GitHub, tanpa komputer (paling mudah)

1. Buka repo **ardiex3-hub/sigmareview** di GitHub.
2. Masuk ke folder **`assets/music`**.
3. Klik **Add file → Upload files**, lalu tarik berkas MP3 Anda ke sana
   (boleh beberapa sekaligus).
4. Klik **Commit changes** (commit langsung ke `main`).
5. Selesai. Alur **Manifest musik** di tab *Actions* berjalan sendiri: memindai
   folder, menulis `manifest.json`, dan menyimpannya kembali (sekitar 10–30
   detik). Setelah GitHub Pages selesai menayangkan (±1 menit), tombol **♪**
   muncul di kepala halaman.

Tidak perlu menjalankan perintah apa pun. Kalau ingin mengecek, buka tab
**Actions → Manifest musik** dan lihat ringkasannya: berapa trek terbaca, ukuran
total, dan berkas mana yang ditolak.

### Cara 2 — lewat saya

Taruh berkasnya di folder `assets/music/` pada ruang kerja ini (atau kirim
tautannya), lalu beri tahu saya. Saya jalankan `npm run musik`, periksa hasilnya,
dan pastikan tombolnya rapi di desktop maupun ponsel sebelum tayang.

### Aturan nama berkas

- Urutan putar mengikuti nama berkas (diurutkan alami: `1, 2, 10`).
- Awali dengan nomor dua digit supaya urutannya jelas:
  `01 - Pembukaan Tenang.mp3`, `02 - Permainan Tengah.mp3`, …
- Hindari tanda `/` dan `\` pada nama — berkas seperti itu akan dilewati.

## Format & ukuran

| Hal | Anjuran |
|---|---|
| Format | `.mp3` (utama), `.m4a`, `.ogg` juga boleh |
| Bitrate | 96–128 kbps — cukup untuk musik latar, hemat data |
| Ukuran | ideal ≤ 5 MB per berkas, total ≤ 30 MB |
| Channel | stereo atau mono, 44,1 kHz |
| Durasi | 1–5 menit; berkas panjang diputar sebagai satu trek |

Berkas yang **tidak** lolos pemeriksaan (bukan audio, terlalu kecil, ekstensi
salah) akan dilaporkan dan tidak dimasukkan ke manifest.

## Lisensi — mohon dibaca

Musik berhak cipta (lagu komersial, rilisan label, rekaman YouTube/Spotify)
**tidak boleh** ditempel di sini: repo ini publik dan tayang di GitHub Pages.
Gunakan salah satu dari:

- komposisi/rekaman Anda sendiri,
- lisensi bebas: **CC0**, **CC-BY** (sebutkan pembuatnya), atau
- musik *royalty-free* yang lisensinya mengizinkan penyajian publik dan
  penyimpanan di repo publik.

Sebutkan sumbernya di `kredit.json` (lihat di bawah). Kalau lisensinya tidak
jelas, jangan taruh — saya akan menanyakannya sebelum memproses.

## Kredit & judul (opsional)

Buat `assets/music/kredit.json` bila ingin judul dan kredit yang lebih rapi
daripada nama berkas:

```json
{
  "01 - Pembukaan Tenang.mp3": {
    "title": "Pembukaan Tenang",
    "credit": "Ardi — CC0"
  }
}
```

Kredit yang terisi otomatis muncul di modal **Kredit & lisensi** di kaki halaman,
jadi pengunjung tahu dari mana musiknya.

## Yang terjadi setelah diproses

- Manifest diperbarui otomatis oleh GitHub Actions (atau `npm run musik` bila
  dikerjakan lokal).
- Tombol **♪** muncul di kepala halaman, di samping tombol suara bidak.
- On/off dengan satu ketukan; pilihannya diingat di peramban.
- Trek diputar berurutan dan kembali ke awal setelah trek terakhir.
- Volume latar sengaja pelan (sekitar 30%) dan naik-turun halus, **tidak**
  pernah berbunyi otomatis saat halaman dibuka — peramban memblokirnya, dan
  tiba-tiba bersuara memang tidak sopan.
- Audio hanya diunduh saat tombol dinyalakan pertama kali (`preload="none"`),
  jadi pengunjung yang tidak memakai musik tidak membayar satu byte pun.
