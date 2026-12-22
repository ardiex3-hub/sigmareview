# Berkas pihak ketiga

| Berkas | Asal | Lisensi |
|---|---|---|
| `chess-0.10.3.js` | [chess.js v0.10.3](https://github.com/jhlywa/chess.js) oleh Jeff Hlywa, disalin apa adanya dari paket npm `chess.js` | BSD-2-Clause (lihat header berkas) |
| `piper/` | [piper-tts-web](https://github.com/therealtimex/piper-tts-web) (MIT) + `piper-wasm` + `onnxruntime-web` | MIT |

`chess-0.10.3.js` disalin ke repo supaya halaman tidak lagi menunggu CDN
(cdnjs) sebelum skrip aplikasi berjalan: satu origin lebih sedikit, tidak ada
DNS/TLS tambahan di jalur kritis, dan situs tetap berfungsi saat CDN bermasalah.
Versinya sengaja dikunci — API 0.10.x dipakai apa adanya oleh `src/*.js`.
