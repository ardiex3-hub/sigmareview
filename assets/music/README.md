# Soundtrack latar

Taruh berkas musik Anda **di folder ini**. Belum ada satu pun berkas di sini, jadi
situs saat ini tidak menampilkan tombol musik dan tidak memuat audio apa pun.

## Cara menaruh

1. Salin berkas ke folder ini, misalnya:
   ```
   assets/music/01 - Pembukaan Tenang.mp3
   assets/music/02 - Permainan Tengah.mp3
   ```
2. Urutan putar mengikuti nama berkas (diurutkan abjad), jadi awali dengan nomor
   dua digit supaya urutannya jelas.
3. Beri tahu saya, atau jalankan sendiri:
   ```bash
   npm run musik
   ```
   Perintah itu memindai folder, memeriksa setiap berkas, lalu menulis
   `manifest.json` — berkas itulah yang dibaca situs.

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

- Tombol **♪** muncul di kepala halaman, di samping tombol suara bidak.
- On/off dengan satu ketukan; pilihannya diingat di peramban.
- Trek diputar berurutan dan kembali ke awal setelah trek terakhir.
- Volume latar sengaja pelan (sekitar 30%) dan naik-turun halus, **tidak**
  pernah berbunyi otomatis saat halaman dibuka — peramban memblokirnya, dan
  tiba-tiba bersuara memang tidak sopan.
- Audio hanya diunduh saat tombol dinyalakan pertama kali (`preload="none"`),
  jadi pengunjung yang tidak memakai musik tidak membayar satu byte pun.
