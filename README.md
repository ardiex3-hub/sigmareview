# SigmaReview

Game review catur gratis yang jalan di browser. Tempel PGN dari Chess.com atau Lichess, lalu Stockfish 19 lite menganalisis tiap langkah.

## Fitur

- Label tiap langkah: Brilliant, Terbaik, Bagus, Kurang akurat, Kesalahan, Blunder
- Akurasi per pemain dan grafik evaluasi
- Komentar coach berbahasa Indonesia (berbasis aturan dan template, tanpa AI)
- Panah langkah terbaik, putar otomatis, lompat ke kesalahan berikutnya atau sebelumnya
- Statistik per label dan daftar momen kritis
- Tema terang atau gelap

## File yang dibutuhkan

Taruh ketiganya di folder yang sama:

- `index.html`
- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm`

Hanya versi `single` yang cocok untuk GitHub Pages. Versi multi-thread butuh pengaturan server khusus.

## Cara pasang di GitHub Pages

1. Unggah ketiga file ke repository ini.
2. Buka Settings, lalu Pages.
3. Pilih Deploy from a branch, branch `main`, folder `/ (root)`, lalu Save.
4. Buka `https://USERNAME.github.io/NAMA-REPO/`.

Kalau setelah review tertulis "Mesin cadangan", berarti file Stockfish tidak ditemukan. Periksa nama file dan pastikan `.wasm` ikut terunggah.

## Menjalankan di komputer sendiri

Jangan buka `index.html` dengan klik dua kali, karena browser memblokir Worker dari `file://`. Jalankan server lokal di folder ini:

```
python -m http.server 8000
```

Lalu buka `http://localhost:8000`.

## Kredit dan lisensi

- **Kode aplikasi** (`index.html`) — MIT, lihat [`LICENSE`](LICENSE).
- **Mesin** — [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 Lite oleh Nathan Rugg dan para kontributor Stockfish, **GPL-3.0**. Berkas `stockfish-*.js` dan `stockfish-*.wasm` di repo ini tunduk pada GPL-3.0, bukan MIT; teks lisensi lengkapnya ada di [`LICENSE-GPL-3.0`](LICENSE-GPL-3.0).
- **Bidak** — Cburnett oleh [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett), **GPLv2+**, dimuat dari [`lichess-org/lila` → `public/piece/cburnett`](https://github.com/lichess-org/lila/tree/master/public/piece/cburnett) lewat jsDelivr.
- **Validasi dan penguraian PGN** — [chess.js](https://github.com/jhlywa/chess.js) 0.10.3 oleh Jeff Hlywa (BSD-2-Clause), dimuat dari cdnjs.
- **Font** — [DM Sans](https://fonts.google.com/specimen/DM+Sans) (SIL Open Font License 1.1), dimuat dari Google Fonts.
- **Pola papan dan koordinat** — diadaptasi dari [chessboard.js](https://github.com/oakmac/chessboardjs) © Chris Oakman (MIT).
