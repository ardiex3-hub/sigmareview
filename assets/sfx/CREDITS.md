# Suara bidak — sumber & lisensi

Delapan berkas WAV pendek (22050 Hz, mono, 16-bit, total ±128 KB) adalah hasil
olah dari dua kumpulan rekaman open source. Tidak ada yang disintesis oleh aplikasi
lagi, jadi tidak ada bunyi "bip komputer".

| Berkas | Sumber | Lisensi |
| --- | --- | --- |
| `move.wav` | [paldegoldo/chessing](https://github.com/paldegoldo/chessing) — `src/sfx/move.wav` | MIT (© 2026 Kaiman) |
| `capture.wav` | idem — `src/sfx/capture.wav` | MIT |
| `castle.wav` | turunan: `move.wav` dua kali, jeda 55 ms | MIT |
| `correct.wav` | idem — `src/sfx/good.wav` | MIT |
| `wrong.wav` | idem — `src/sfx/wrong.wav` | MIT |
| `check.wav` | [flawchess/flawchess](https://github.com/flawchess/flawchess) — `frontend/public/sound/Check.mp3` | CC0 (set "Walnut", karya sendiri) |
| `promote.wav` | idem — `frontend/public/sound/WinChime.mp3` (600 ms pertama) | CC0 |
| `mate.wav` | idem — `frontend/public/sound/Checkmate.mp3` (850 ms pertama) | CC0 |

Catatan penting soal sumber kedua: set "Walnut" di `flawchess` dinyatakan CC0
di README repo itu. Berkas `Move.mp3` di repo tersebut **bukan** CC0 (potongan
rekaman dari sounddino.com yang tanpa lisensi jelas), jadi berkas itu sengaja
**tidak** dipakai di sini — suara langkah diambil dari `chessing`.

Pengolahan (semua berkas): potong senyap, resample ke 22050 Hz mono, fade masuk
1,5 ms dan fade keluar 12 ms supaya tidak ada "klik" di ujung, lalu normalisasi
puncak per peran (langkah 0,42; tangkap 0,80; skak 0,60; promosi 0,72; mat 0,85).
Skrip yang melakukan ini ada di `tools/build-sfx.py` — jalankan ulang dengan
folder berisi berkas mentah dari kedua repo di atas bila ingin mengubahnya.

Ukuran kecil itu disengaja: kedelapan berkas dimuat sekali saat pengguna pertama
kali menyentuh halaman (atau menyalakan suara), lalu diputar lewat Web Audio tanpa
jaringan. Kalau pengambilan gagal, aplikasi kembali ke bunyi sintetis lama, jadi
tombol suara tidak pernah menjadi bisu.
