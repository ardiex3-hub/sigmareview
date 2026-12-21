# Arsitektur CaturLab

Dokumen ini untuk kamu (dan untuk saya) saat menambah fitur. Tujuannya satu: **tahu harus menaruh kode di mana, dan apa yang bisa merusak**.

## Prinsip

1. **Tanpa build step.** Berkas yang dikirim ke GitHub Pages sama persis dengan yang ada di repo. Tidak ada bundler, tidak ada `dist/`.
2. **Skrip klasik, satu scope.** `index.html` memuat `src/*.js` sebagai `<script src>` biasa (tanpa `defer`, tanpa `type="module"`). Semua berkas berbagi **satu** scope global, sama seperti versi satu-berkas dulu. Urutan pemuatan = urutan di `index.html`.
3. **Hanya `index.html` yang berisi kerangka.** Meta/SEO/JSON-LD dan skrip tema kecil (±120 byte) tetap inline; CSS di `assets/app.css`.
4. **Setiap perubahan diverifikasi tes.** `npm test` (240+ pemeriksaan) dan CI browser.

## Peta berkas

| Berkas | Isi | Tambahkan di sini kalau… |
|---|---|---|
| `index.html` | kerangka DOM, meta, JSON-LD, skrip tema | hanya markup/meta baru |
| `assets/app.css` | seluruh gaya | gaya baru |
| `assets/maou.svg` | maskot Maou: kucing putih, SVG 96x96, tanpa rujukan jaringan | bentuk/ekspresi maskot berubah |
| `src/01-ui.js` | helper DOM (`$`, `icon`), tema, suara, modal, TTS wrapper, state awal | helper UI umum, modal, preferensi tersimpan |
| `src/02-analysis.js` | `parse`, `analyse`, `grade`, `brilliancy`, `sacInfo`, `paintReview`, `finish`, daftar label | aturan penilaian, label baru, alur analisis |
| `src/03-board.js` | `drawBoard`, `describe`, `variation`, `coach`, `gameStats`, `gameReport`, `graph` | tampilan papan, narasi coach, isi laporan |
| `src/04-live.js` | `Live`, `paintLiveStrip`, `liveTick`, `applyLiveEval` | fitur analisis live |
| `src/05-book.js` | `lookupBook`, `loadBook`, `markBook` | teori/buku pembukaan |
| `src/06-branch.js` | `beginBranch`, `commitMove`, `boardClick`, promosi, keluar cabang | fitur papan interaktif & cabang |
| `src/07-view.js` | `graph`, `tab`, `render`, `go`, `stop`, pintasan keyboard | navigasi langkah/tampilan |
| `src/08-training.js` | mode latihan, `tacticalIdea`, motif, `consequence` | latihan & motif taktik |
| `src/09-import.js` | `Importer`: impor game dari akun Lichess/Chess.com (API publik, langsung dari browser), daftar game, jalan mundur bila CORS memblokir | sumber impor baru, atau integrasi API lain |

Urutan itu **penting**: `01-ui.js` mendefinisikan `moves`, `positions`, `players`, `BOOK`; berkas lain memakainya saat runtime, jadi letaknya harus setelahnya.

## Kontrak data

`positions[i]` — satu posisi (i = 0 adalah posisi awal):

| Medan | Arti |
|---|---|
| `fen` | FEN posisi |
| `cp` | skor centipawn **dari sudut pandang Putih** |
| `distance` | jarak skakmat, juga dari sudut pandang Putih (positif = Putih yang mat); `null` kalau bukan skakmat |
| `mate` | `true` kalau posisi ini skakmat |
| `best`, `pv` | langkah terbaik dan garis utama mesin |
| `mat` | materi (Putih − Hitam) |
| `book` | `true` kalau posisi ini masih teori |

`moves[i]` — langkah yang menghasilkan `positions[i+1]`: `color, san, from, to, piece, captured, promotion, flags`, lalu hasil penilaian: `label, label0, loss, acc, brill, book, bookName, liveChanged`.

Alur: `parse()` → `analyse()` → `finish()` yang memanggil `grade()` untuk tiap langkah, lalu `paintReview()`, `markBook()`, dan `loadBook()`.

## Resep menambah fitur

**Label baru** (mis. "Great"):
1. `src/02-analysis.js`: `labels`, `symbols`, `colors`, `labelSay`.
2. `grade()`: tentukan kapan label itu dipakai (urutan prioritas penting — Brilian sudah menang di akhir).
3. `assets/app.css`: warna badge memakai `--c`.
4. `tests/brilliant.test.js` atau tes baru: kunci perilakunya.

**Mengubah aturan penilaian:** `grade`, `brilliancy`, `sacInfo` di `src/02-analysis.js`. Selalu tambah kasus di `tests/brilliant.test.js` — di sanalah bukti bahwa aturannya bekerja.

**Menambah bagian laporan:** `gameReport()` di `src/03-board.js`; ada tes di `tests/report.test.js` yang memeriksa tidak ada `undefined`/`NaN`.

**Motif taktik baru:** `tacticalIdea()` di `src/08-training.js`; uji di `tests/motifs.test.js` (satu baris = satu motif).

**Fitur yang butuh data baru dari mesin:** mulai dari `analyse()`/`Live` (02/04), simpan di `positions[i]`, lalu pakai di tampilan.

## Gaya visual (design system)

`assets/app.css` disusun dua lapis:

1. **Token** di `:root` dan `:root.dark` — warna, elevasi (`--e1..e3`), radius
   (`--r-xs..xl`), ritme (`--s1..s7`), gerak (`--ease`, `--dur`), tipografi
   (`--font`, `--fs-*`). Nama lama (`--bg`, `--paper`, `--text`, `--sub`,
   `--line`, `--green`, `--mint`, `--soft`, `--glow`, `--shadow`) dipertahankan
   supaya 300+ aturan lama tetap jalan.
2. **Lapisan penyempurnaan** di paling akhir berkas (ditandai komentar besar).
   Isinya permukaan, kontrol, fokus, dan gerak. Aturan lapisan ini **tidak boleh
   mengubah geometri tata letak** — grid, ukuran papan, dan tinggi komponen
   kritis tetap seperti semula.

Aturan praktis:

- Komponen baru: taruh gayanya di lapisan penyempurnaan, pakai token, jangan
  tulis heksadesimal langsung.
- Warna label (`colors[]` di `src/02-analysis.js`) dipakai grafik dan legenda.
  Untuk latar badge dipakai `colorsInk[]` yang lebih gelap agar glyph putih
  mencapai kontras >= 4.5:1. Kalau menambah label, tambahkan dua warna.
- Teks sekunder pakai `--sub`, aksen pakai `--green` (teks) atau `--accent`
  (isi tombol), pesan galat `--danger`, chip terisi `--fill`/`--fill-ink`.
- Font memakai tumpukan sistem (SF Pro di Apple), tidak ada font dari CDN —
  halaman tetap tampil benar saat luring dan tidak menunggu unduhan font.

`tests/design.test.js` mengunci semua ini: token wajib ada, setiap `var()`
terdefinisi, pasangan warna lulus WCAG AA, serta ada `:focus-visible`,
`prefers-reduced-motion`, dan target sentuh. `tests/e2e/layout.spec.js`
memeriksa luapan horizontal di 360/414/768/1280 px, ukuran target sentuh,
cincin fokus, dan kepala halaman yang menempel.

## Impor dari akun (Lichess / Chess.com)

`src/09-import.js` mengambil 10 permainan terbaru lewat API publik, menampilkan
daftar, lalu memuat PGN pilihan ke `#pgn` dan menekan `#submit` — jadi jalur
analisisnya sama persis dengan PGN yang ditempel manual.

- **Lichess**: `GET /api/games/user/{user}?max=10` (teks PGN). Endpoint `/api/`
  mengirim header CORS, jadi panggilan dari browser berjalan normal.
- **Chess.com**: `GET /api.chess.com/pub/player/{user}/games/archives` lalu satu
  arsip bulanan. Chevron: publik tidak selalu mengirim header CORS. Kalau
  browser memblokirnya, modul ini menampilkan jalan mundur (buka halaman arsip,
  unduh PGN, tempel manual) — **jangan** menambah proxy pihak ketiga; data
  pengguna tidak boleh lewat server orang lain.
- Hanya dua permintaan per klik (Chess.com), tidak ada percobaan ulang otomatis,
  dan tombol dikunci selama memuat agar tidak menabrak batas laju.
- Varian non-standar (chess960 dan sejenisnya) disaring. Nama pemain selalu
  di-escape sebelum masuk HTML; tautan dibuat lewat DOM, bukan `innerHTML`.

Bila menambah sumber baru: tambahkan entri di `SITES` (label, pola username,
URL), parser kecil, lalu uji dengan `tests/import.test.js` (stub `fetch`, tanpa
internet).

## Maskot Maou

Maou (kucing putih, `assets/maou.svg`) adalah wajah dari coach. Aturan yang
dipegang:

- **Satu aset SVG**, ditulis tangan, tanpa rujukan jaringan dan tanpa skrip di
  dalamnya. Tajam di ukuran apa pun dan aman untuk dibundel luring.
- Gambar selalu **dekoratif** (`alt=""`) karena namanya sudah ada sebagai teks
  di sebelahnya. Jangan menaruh teks penting di dalam SVG.
- Muncul di tiga tempat: header panel `#coach` (`maouHead()` di `src/01-ui.js`),
  layar progres (`#progress .maouBig`), dan satu kalimat di panduan.
- Animasi mengangguk memakai `--ease` dan otomatis berhenti saat pengguna
  meminta `prefers-reduced-motion`.
- `tests/mascot.test.js` menjaga struktur aset (viewBox, tanpa skrip, ukuran) dan
  penempatannya; `tests/e2e/mascot.spec.js` membuktikan SVG benar-benar terurai
  menjadi gambar 96x96 di Chromium.

## Tes

```bash
npm install
npm test                 # 8 berkas, jsdom, tanpa jaringan
npm test -- book         # hanya yang namanya cocok
npm run serve            # coba manual di http://127.0.0.1:4173
npm run test:e2e         # Chromium + Stockfish WASM (butuh `npx playwright install chromium`)
```

- `tests/lib/harness.js` memuat **index.html asli**, lalu menyisipkan setiap `<script src>` lokal secara inline. Kalau `index.html` menyebut berkas yang tidak ada, tes gagal — bukan lulus diam-diam.
- `tests/globals.test.js` menjaga arsitektur: menolak nama top-level ganda dan menolak logika besar kembali ke `index.html`.
- `tests/e2e/review.spec.js` satu-satunya yang memakai mesin sungguhan; jalannya di CI.

Saat menulis tes baru: jangan pernah menuliskan path absolut (`/home/...`, `/tmp/...`). Pakai `require('./lib/harness').ROOT` atau path relatif — CI berjalan di direktori lain.

## Jebakan yang sudah pernah menggigit

- **TDZ:** `let`/`const` top-level di berkas yang dimuat *setelah* pemakaiannya akan melempar `ReferenceError` saat load. Kalau butuh urutan berbeda, pakai `function` (di-hoist) atau pindahkan deklarasinya ke `01-ui.js`.
- **`window.x` ≠ `let x`:** variabel top-level `let` bukan properti `window`. Kode tes yang menyetel `globalThis.positions = …` tidak mengubah `positions` milik aplikasi; tulis `positions = …` di dalam `window.eval`.
- **jsdom tidak memuat CDN:** `chess.js` disuntikkan oleh harness; `fetch('openings.txt')` harus di-stub.
- **Tidak ada `defer`:** urutan `<script src>` di `index.html` adalah urutan eksekusi. Menambah berkas baru: taruh di akhir, kecuali memang harus lebih awal.
- **`process.exit()` di tengah berkas tes** pernah membuat 5 pemeriksaan tidak pernah jalan. Jangan keluar lebih awal dari tes.

## Alur kerja

1. Satu fitur = satu PR kecil.
2. `npm test` wajib hijau sebelum push; CI juga menjalankan uji browser.
3. Kalau mengubah perilaku penilaian, sebutkan di badan PR aturan lama vs baru, dan lampirkan bukti dari tes.
