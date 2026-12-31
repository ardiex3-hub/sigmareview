# CaturLab

> Repo GitHub-nya bernama `sigmareview`, tetapi nama produk dan situsnya **CaturLab**.

Game review catur gratis yang jalan di browser. **Impor langsung dari akun Lichess atau Chess.com** (atau tempel PGN sendiri), lalu Stockfish 19 lite menganalisis tiap langkah.

Dibuat oleh **Ardi**.

## Website

Situs live: **https://ardiex3-hub.github.io/sigmareview/**

Dilayani GitHub Pages dari branch `main`, folder root. Setiap push ke `main` langsung tayang (sekitar satu menit).

### Agar muncul di hasil pencarian

Yang sudah disiapkan di repo ini:

- `<title>` dan `<meta name="description">` berbahasa Indonesia
- `rel="canonical"`, meta `robots` (`index,follow`), Open Graph + Twitter Card, dan `og-image.png` 1200×630
- Data terstruktur JSON-LD `WebApplication` di dalam `index.html`
- `sitemap.xml`, `robots.txt`, `favicon.svg`, `apple-touch-icon.png`
- `.nojekyll` supaya GitHub Pages menyajikan berkas apa adanya tanpa build Jekyll

Langkah manual yang hanya bisa dilakukan pemilik repo, cukup sekali:

1. Buka [Google Search Console](https://search.google.com/search-console), tambahkan properti `https://ardiex3-hub.github.io/sigmareview/`.
2. Verifikasi dengan metode **HTML tag**, lalu tempel tag `google-site-verification` ke `<head>` `index.html`.
3. Di menu **Sitemaps**, kirim `sitemap.xml`.
4. Buka **URL Inspection** untuk halaman utama, lalu **Request indexing**.
5. Ulangi di [Bing Webmaster Tools](https://www.bing.com/webmasters) (bisa impor langsung dari Search Console).

Catatan:

- Untuk project page seperti ini, crawler hanya membaca `robots.txt` di root domain `ardiex3-hub.github.io`, bukan di `/sigmareview/robots.txt`. Berkas di repo ini tetap benar dan otomatis berlaku kalau nanti pindah ke custom domain (tambahkan file `CNAME`).
- Hasil di mesin pencari tidak instan. Setelah sitemap dikirim, biasanya perlu beberapa hari sampai beberapa minggu.

## Tampilan

Desain 2026: kanvas netral `#f5f5f7` dengan kartu putih, kepala halaman kaca
selebar layar yang menempel saat menggulir, tipografi sistem yang rapat, satu
aksen hijau, dan bayangan berlapis yang nyaris tak terlihat — tenang dan terasa
mahal, tanpa satu pun font atau gambar dari CDN. Papan memakai palet sage, dan
setiap gerak dimatikan bila pengguna memilih `prefers-reduced-motion`.

Token desain (warna, radius, jarak, ukuran teks, bayangan) tersedia untuk Figma:
`docs/design-tokens.json`, dihasilkan dari `assets/app.css` oleh
`node tools/build-tokens.js` dan bisa diimpor lewat plugin Tokens Studio. Uraian
lengkap ada di [`docs/DESIGN.md`](docs/DESIGN.md).

## Protokol & kinerja

Situs ini statis, jadi yang bisa dikendalikan hanyalah apa yang diminta peramban, kapan, dan dari mana. Rincian lengkap ada di **[docs/PERFORMANCE.md](docs/PERFORMANCE.md)**; ringkasnya:

- **Nol CDN di jalur kritis.** `chess.js` dan dua belas bidak ikut di repo (`vendor/`, `assets/pieces/`). Sebelumnya halaman harus menghubungi cdnjs (DNS + TLS) sebelum skrip aplikasi bisa jalan, dan bidak dipatok ke cabang `@master` yang isinya bisa berubah sewaktu-waktu. Sekarang semua dari origin yang sama — dan tetap utuh saat luring.
- **Service worker (`sw.js`).** Navigasi dan berkas kerangka memakai *network-first* (versi baru selalu menang saat daring), aset berat (wasm mesin, rekaman suara, puzzle, buku pembukaan) memakai *cache-first* + pembaruan di latar. Wasm 1,8 MB dan 9000 puzzle tidak diunduh lebih awal — hanya saat dipakai. Hanya didaftarkan di HTTPS, jadi tes browser di `localhost` tidak tercampur cache.
- **Preconnect sesuai kebutuhan.** Dua `preconnect` ke CDN di `<head>` dihapus; sambungan ke jsDelivr/Hugging Face baru dibuka saat tombol **Suara natural** ditekan.
- **CSP + Referrer-Policy lewat `<meta>`.** Kebijakan mengizinkan persis yang dipakai: WebAssembly (`'wasm-unsafe-eval'`), worker, blob audio, API Lichess/Chess.com, dan unduhan model suara — sisanya ditolak. `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- **Anggaran byte yang dijaga tes.** Jalur kritis (html + css + skrip + bidak yang tampil) **391 KB mentah / 132 KB terkompresi**; `tests/performance.test.js` gagal kalau melewati 393 KB / 135 KB, atau kalau ada skrip pihak ketiga, preconnect, atau berkas precache baru yang menyelinap masuk.

## Fitur

- **Coach bernama Maou**: kucing putih kartun yang menemani panel analisis dan menjelaskan tiap langkah dengan bahasa manusia.
- **Menu navigasi**: Review, Puzzle, Latihan, Laporan, Impor, dan Panduan di kepala halaman — mendatar di layar lebar, panel lipat di ponsel.
- **Catatan posisi yang konkret**: di bawah setiap langkah, Maou menampilkan empat catatan pendek dari 97 aturan — masing-masing satu judul tebal yang bisa berdiri sendiri plus satu baris penjelas kecil — lalu satu baris ringkasan penutup. Sisanya (maksimal sepuluh) bisa dibuka dengan satu klik. Setiap catatan diusahakan menyebut benda yang benar-benar ada di papan: bidak apa, di petak mana, diserang siapa, berapa pion nilainya — mis. *"Kuda c5 tidak dijaga siapa pun dan diserang gajah g2"* atau *"Pion bebas e5 tinggal tiga petak dari promosi"*, bukan kalimat umum yang bisa ditempel di posisi mana pun. Bahannya: materi, struktur pion, bidak ringan, benteng, raja, motif taktik, **apa yang berubah karena langkah itu**, **ancaman lawan yang sedang mengintai**, **perbandingan dengan langkah mesin** (berapa pion lebih baik dan ciri apa yang menyebabkannya), serta peta petak lemah. Angka dan petak tetap nyaman dibacakan karena narasi suara ditransliterasi lebih dulu — "c5" dibaca "ce lima", "0,4" dibaca "nol koma empat".
- **Mode puzzle taktik**: 9.000 puzzle dari basis data Lichess (CC0) disimpan lokal di `puzzles.csv`, bisa disaring per tema (72 tema) dan tingkat kesulitan (400–3300). Anda memainkan sisi penyerang, lawan menjawab sendiri, ada petunjuk dua tingkat, pengulangan, dan lihat jawaban. **Tidak ada coach di mode ini** — begitu puzzle selesai (atau jawabannya ditampilkan), tombol **Buka papan analisis** memuat seluruh langkahnya sebagai PGN ber-header FEN, jadi Stockfish, label langkah, dan Maou bekerja seperti review biasa. Tombol **Puzzle harian Lichess** mengambil puzzle hari ini langsung dari API publik lichess.org (butuh koneksi).
- **Suara bidak asli**: langkah, tangkap, rokade, skak, promosi, skakmat, dan nada benar/salah kini memakai delapan rekaman WAV pendek (total ±113 KB dari `paldegoldo/chessing` MIT dan set CC0 `flawchess`) yang diputar lewat Web Audio — bukan lagi nada osilator. Nada langkah diberi variasi kecepatan dan kenyaringan kecil supaya pengulangan tidak terasa seperti mesin, dan kalau berkas gagal dimuat aplikasi kembali ke bunyi sintetis lama. Sumber, lisensi, dan resep pengolahannya ada di `assets/sfx/CREDITS.md` + `tools/build-sfx.py`.
- **Suara natural (opsional)**: suara bawaan peramban terdengar seperti mesin. Di panel Maou ada tombol **Suara natural** yang memakai Piper — mesin TTS neural open source (MIT) yang jalan di perangkat sendiri lewat WebAssembly, bukan server. Model suara Indonesia `id_ID-news_tts-medium` dari `rhasspy/piper-voices` diunduh sekali (±63 MB) ke penyimpanan peramban, lalu dipakai tanpa internet. Selama model belum siap atau gagal diunduh, aplikasi tetap bersuara lewat suara bawaan peramban — dan pemilih suara bawaan kini mendahulukan suara neural/online (mis. "Microsoft … Online (Natural)", Google) alih-alih eSpeak. Peramban tanpa WebAssembly/OPFS (atau jsdom) tidak pernah memuat mesin ini.
- **Impor dari akun**: tulis username Lichess atau Chess.com, pilih satu dari 10 permainan terbaru, review langsung berjalan. Diambil langsung dari API publik sumbernya — tanpa akun, tanpa server perantara.
- Label tiap langkah: Brilliant, Terbaik, Bagus, Kurang akurat, Kesalahan, Blunder
- **Brilliant** memakai gagasan chess.com: langkah yang benar-benar menyerahkan materi (menteri, benteng, atau bidak) — dihitung dari selisih materi setelah langkah itu **dan** balasan terbaik lawan, sehingga tukar-menukar setara bukan korban. Asalkan nilainya tidak turun sampai "kurang akurat", langkah itu Brilliant meski bukan puncak mesin; korban yang memaksa skakmat selalu dihitung, termasuk bila itu satu-satunya langkah legal. Langkah buku tidak pernah diberi label ini.
- **Langkah buku/teori** dikenali dari data pembukaan lichess (CC0): diberi tanda `buku`, nama pembukaan disebut di laporan dan coach, dan langkahnya tidak dihitung dalam akurasi, ACPL, maupun skor performa (bisa diubah lewat centang)
- Akurasi per pemain dan grafik evaluasi, dengan penanda berwarna di titik Brilliant, Kurang akurat, Kesalahan, dan Blunder; klik grafik untuk melompat ke langkahnya
- Laporan permainan: siapa yang keluar dari pembukaan dengan keunggulan (disembunyikan bila seimbang), titik balik dan kesalahan terbesar, cara sisi yang menang mengonversi keunggulan, akurasi serta ACPL per fase (pembukaan, permainan tengah, akhir), dan skor performa 0–100
- Komentar coach berbahasa Indonesia (berbasis aturan dan template, tanpa AI) dengan puluhan motif: serangan ganda, skak ganda, serangan terbuka, tusukan, baterai, baris belakang, fianchetto, pos luar, terobosan pion, pion bebas, badai pion, pion terisolasi dan bertumpuk, benteng di baris ketujuh, lajur terbuka dan semi-terbuka, promosi bawah, hingga raja yang belum rokade
- **Bidak yang bergerak, bukan melompat**: setiap langkah — milik Anda, balasan mesin, cabang percobaan, maupun langkah puzzle — digeser 200 ms dari petak asalnya (rokade ikut menggeser benteng). Bidak juga bisa **diseret** dengan tetikus atau jari di papan analisis, papan puzzle, dan papan latihan; lepas di petak tujuan sama dengan satu klik, dan klik susulan setelah seret tidak dihitung dua kali. Animasi dimatikan bila perangkat meminta `prefers-reduced-motion`
- Efek suara papan (langkah, tangkapan, skak, skakmat) dengan tombol on/off, shortcut **M**
- **Soundtrack latar opsional**: taruh MP3 di `assets/music/`, jalankan `npm run musik`, lalu tombol ♪ on/off muncul di kepala halaman (tidak pernah autoplay, tidak diunduh sebelum dinyalakan)
- Analisis **live** dengan Stockfish pada posisi yang sedang dilihat: kedalaman dan NPS berjalan, satu panah rekomendasi engine, dan label langkah ikut diperbarui (ditandai `live`) bila evaluasinya berbeda dari analisa awal
- **Penilai posisi**: panel di bawah grafik menjawab *kenapa* sebuah posisi dinilai begitu, dan **langkah apa yang layak dicoba**. 18 ciri dibaca langsung dari papan — materi, penempatan bidak, pion ganda/terasing/terbelakang/bebas, pulau pion, kebebasan bidak, ruang, keamanan raja, raja aktif, benteng di jalur terbuka, pasangan gajah, kuda di titik kuat, bidak tergantung, bidak terikat, giliran — lalu dijumlahkan menjadi angka centipawn yang **bisa dipecah per ciri**. Bobotnya bukan angka kira-kira: satu lapis bobot (perceptron) dilatih di peramban dengan kuadrat terkecil ber-regularisasi memakai penilaian NNUE Stockfish untuk semua posisi di game itu (materi dikunci 100 cp karena itu fakta, sisanya dipelajari), dan panel menyebut skor kecocokannya. Bobotnya **bertahap**: keamanan raja menyusut hampir habis di akhir permainan, pion bebas justru berlipat, dan raja yang aktif baru bernilai setelah menteri habis. Panel juga **menamai struktur pion** yang sedang dimainkan (IQP, Carlsbad, landak, rantai Prancis, India Raja, Sisilia, stonewall, simetris) beserta rencana yang memang lahir dari struktur itu, lalu **menyarankan satu langkah**: semua langkah legal dicoba dengan model yang sama dan yang terbaik ditampilkan bersama ciri yang mendorongnya — dengan koreksi taktis supaya tidak menyarankan bidak yang langsung dimakan. Setiap langkah juga menjelaskan **apa yang berubah** dalam satuan cp, plus ancaman nyata (bidak tanpa pembela, skakmat satu langkah) dan rencana singkat. Tanpa jaringan saraf baru: Stockfish sudah NNUE, dan jaringan kedua hanya akan lebih lemah, menambah unduhan, serta tetap tidak menjelaskan apa pun. Ada `tests/penilai.test.js` (80 pemeriksaan) yang menjaga simetri warna (posisi cermin = negasi nilai), konsistensi total dengan jumlah ciri, penyusutan bobot antar fase, pengenalan struktur, legalitas dan kejujuran saran, serta pemulihan bobot dari data sintetis.
- **Bilah evaluasi real-time**: bilah di samping papan ikut bergerak pada setiap pembaruan Stockfish — bukan hanya setelah pencarian selesai — dengan titik berdenyut sebagai tanda angka masih diperdalam. Bilah digeser lewat `transform` (dikerjakan kompositor) dan semua penulisan diantrekan ke satu bingkai, jadi puluhan baris `info` per detik tidak membuat halaman tersendat; transisinya 120 ms dan mati sendiri bila perangkat meminta kurangi gerak
- **Papan yang hidup**: bidak masuk berurutan dari lajur kiri ke kanan dengan sapuan cahaya, setiap langkah baru mengkilatkan petak asal/tujuan, kuda melompat melengkung, tangkapan memercikkan serpihan, raja bergoyang berdenyut merah saat diskak, promosi memunculkan cincin, skakmat mengguncang papan, titik langkah sah memantul masuk, dan cahaya lembut mengikuti kursor di atas papan (semua padam saat `prefers-reduced-motion`)
- **Bahan dan cahaya**: halaman punya aurora tiga titik + butir halus (noise SVG) supaya gradien tidak berpita, kartu memakai garis rambut bergradasi dan (bila didukung) kaca `backdrop-filter` 16 px, papan diberi bingkai berbayang, ucapan coach menjadi gelembung, dan kepala halaman menampilkan garis kemajuan gulir — semuanya lapisan CSS terakhir yang tidak mengubah tata letak
- **Gerak antarmuka di seluruh halaman**: tombol dan tautan menyala mengikuti kursor atau jari (gradien radial dari posisi penunjuk, tanpa elemen tambahan), beriak di titik tekan, dan tombol utama melepas kilau saat ditunjuk; petak papan sedikit menyala dan bidaknya naik saat dilewati. Setiap halaman masuk dengan bagian-bagiannya menyusul berurutan (55 ms per bagian, lewat satu `MutationObserver` — jadi halaman yang dibuka dari menu pun ikut beranimasi), judul berkilau pelan, maskot progres melayang, dan puzzle atau latihan yang berhasil memercikkan butir warna dari judulnya. Semuanya hiasan: padam sendiri saat `prefers-reduced-motion` (JS-nya berhenti menggambar, CSS-nya memaksa `none!important`), dan tidak menambah dependensi — hanya `src/16-gerak.js` (6,3 KB) + bagian "gerak antarmuka" di `assets/app.css` (5,3 KB), ±11,7 KB sebelum gzip
- **Cabang percobaan**: klik atau seret bidak ke petak tujuan untuk mencoba langkah sendiri, terpisah dari game asli — laporan dan statistik tetap milik game asli
- Komentar coach bisa dibacakan dengan TTS Bahasa Indonesia, dengan tombol on/off sendiri; yang dibacakan hanya uraiannya, tanpa notasi langkah dan tanpa angka evaluasi
- Panah langkah terbaik, putar otomatis, lompat ke kesalahan berikutnya atau sebelumnya
- Statistik per label dan daftar momen kritis
- Tema terang atau gelap; pilihan disimpan dan dipakai lagi saat halaman dibuka (bila belum memilih, mengikuti mode sistem)

## Soundtrack latar (opsional)

Folder **`assets/music/`** sudah disiapkan untuk musik latar. Saat ini kosong, jadi
situs belum menampilkan tombol musik dan tidak memuat audio apa pun. Cara
menaruh berkas, format, ukuran, dan syarat lisensinya ada di
[`assets/music/README.md`](assets/music/README.md).

Alurnya:

1. Unggah berkas `.mp3` (atau `.m4a`/`.ogg`) ke `assets/music/` lewat halaman
   GitHub (*Add file → Upload files → Commit*), diawali nomor supaya urutan
   putarnya jelas.
2. Alur **Manifest musik** di GitHub Actions memindai folder itu, memeriksa
   setiap berkas benar-benar audio (header, ukuran), lalu menyimpan
   `assets/music/manifest.json` kembali ke repo. Bisa juga manual:
   `npm run musik`.
3. Tombol **♪** muncul sendiri di kepala halaman, di samping tombol suara bidak:
   on/off satu ketukan, trek bergiliran, pilihan diingat peramban, volume pelan
   (~30%) dengan naik-turun halus. Musik **tidak pernah** berbunyi otomatis —
   peramban memblokirnya, dan tiba-tiba bersuara memang tidak sopan.

Audio hanya diunduh saat tombol dinyalakan pertama kali (`preload="none"`), dan
MP3 tidak pernah masuk precache service worker — pengunjung yang tidak memakai
musik tidak membayar satu byte pun. Kredit trek (dari `kredit.json` di folder
yang sama) otomatis muncul di modal **Kredit & lisensi**.

## Kapan sebuah langkah disebut Brilliant

1. Setelah langkah itu **dan** balasan terbaik lawan, materi pemain berkurang minimal satu poin — jadi korban sungguhan, bukan pertukaran setara. Korban itu diterima lawan (balasan terbaiknya memang menangkap).
2. Nilainya tidak turun sampai "kurang akurat": boleh sekadar "Bagus", tidak harus puncak mesin. Korban yang sudah jatuh ke "Kurang akurat" atau lebih buruk tidak dihitung.
3. Bukan skakmat langsung — skakmat seketika tidak menyerahkan materi apa pun.
4. **Korban yang memaksa skakmat selalu dihitung**, termasuk bila itu satu-satunya langkah legal atau posisinya sudah menang, karena skakmat tetap tujuan akhir.
5. Di luar kasus skakmat: posisi belum diputuskan (peluang menang 5%–95%), setelah langkah tidak tertinggal lebih dari sekitar 2,5 poin, dan bukan langkah terpaksa (korban di langkah yang cuma punya satu pilihan tidak bermakna).
6. Langkah buku dikecualikan, karena teorinya sudah dinilai buku.

Batasnya: aplikasi hanya punya evaluasi satu langkah ke depan dari mesin, jadi korban yang sebenarnya kembali dalam kombinasi lebih panjang bisa saja lolos atau terlewat. Ini perkiraan, bukan putusan.

## Data pembukaan

`openings.txt` berisi 3.865 garis teori dari [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0-1.0), diolah menjadi urutan UCI:

```
ECO|Nama pembukaan|e2e4 e7e5 g1f3 ...
```

Berkas ini dimuat **setelah analisis selesai** (lazy), ±377 KB mentah / ±61 KB gzip, dan hanya berisi teks — tidak ada data pribadi. Untuk membuat ulang setelah memperbarui dataset:

```bash
node tools/build-openings.js a.tsv b.tsv c.tsv d.tsv e.tsv > openings.txt
```

Skrip itu butuh `chess.js` (dev saja) untuk mengubah SAN menjadi UCI.

## Struktur proyek

Aplikasi dipecah menjadi berkas kecil yang dimuat sebagai skrip klasik (tanpa bundler): `index.html` hanya kerangka, `assets/app.css` berisi gaya, dan `src/01-ui.js` … `src/08-training.js` berisi logika sesuai urutan pemuatan. Rincian peta berkas, kontrak data, dan resep menambah fitur ada di **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

```
index.html          kerangka, meta, JSON-LD (+ skrip tema ±230 byte)
assets/app.css      seluruh gaya
assets/sfx/         delapan WAV suara bidak (sumber & lisensi di CREDITS.md)
src/01-ui.js        helper DOM, tema, suara, modal, state awal
src/02-analysis.js  PGN → Stockfish → label (termasuk Brilian) → akurasi
src/03-board.js     papan, coach, stats, grafik, laporan
src/04-live.js      analisis live
src/05-book.js      buku pembukaan (CC0 lichess)
src/06-branch.js    cabang percobaan sendiri
src/07-view.js      navigasi langkah & tampilan
src/08-training.js  mode latihan & motif taktik
src/09-import.js    impor game dari Lichess / Chess.com
src/10-coach.js     mesin catatan coach (97 aturan konkret)
src/11-menu.js      menu navigasi kepala halaman
src/12-puzzle.js    mode puzzle Lichess (tanpa coach, jembatan ke analisis)
src/13-voice.js     suara natural: status, antrean teks, pemutaran, fallback
src/14-voice-piper.mjs  jembatan modul ES ke mesin Piper (dimuat runtime)
src/15-music.js     soundtrack latar (manifest, pemudaran volume, ingatan pilihan)
src/16-gerak.js     gerak antarmuka: riak, sorot kursor, masuk berurutan, garis gulir
src/17-papan.js     gerak papan & bidak (kilat, serpihan, goyang raja, promosi)
src/18-penilai.js   penilai posisi: 18 ciri bertahap, struktur pion, saran langkah, panel alasan
vendor/piper/       pustaka piper-tts-web (MIT) + catatan patch di NOTICE.md
vendor/chess-0.10.3.js  chess.js dari repo sendiri (BSD-2), bukan CDN
assets/pieces/      dua belas bidak Cburnett (GPLv2+, ±12 KB) — tanpa CDN
assets/music/       soundtrack latar: taruh MP3 di sini + manifest.json (npm run musik)
sw.js               service worker: kunjungan kedua instan, tetap terbuka saat luring
puzzles.csv         9.000 puzzle taktik Lichess (CC0) — PuzzleId,FEN,Moves,Rating,Themes
tests/              tes jsdom + uji browser Playwright
tools/              build-openings.js, serve.js
```

## Pengembangan

```bash
npm install          # dependensi tes saja (jsdom, chess.js, Playwright)
npm test             # 240+ pemeriksaan di jsdom, tanpa jaringan
npm run serve        # http://127.0.0.1:4173 untuk mencoba di browser
npm run musik        # pindai assets/music/*.mp3 -> manifest soundtrack
npm run test:e2e     # Chromium sungguhan + Stockfish WASM (butuh `npx playwright install chromium`)
```

CI di GitHub Actions menjalankan `npm test` dan uji browser di setiap pull request.

## File yang dibutuhkan

Berkas inti (wajib, harus di folder yang sama):

- `index.html`
- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm`

Berkas pendukung situs (disarankan, agar rapi di hasil pencarian dan saat tautan dibagikan):

- `favicon.svg`, `apple-touch-icon.png`
- `og-image.png`
- `sitemap.xml`, `robots.txt`
- `.nojekyll` (mencegah GitHub Pages memproses situs lewat Jekyll)

Hanya versi `single` yang cocok untuk GitHub Pages. Versi multi-thread butuh pengaturan server khusus.

**Kalau mesin gagal dimuat:** aplikasi kini memeriksa berkas `.wasm` lebih dulu (satu permintaan `HEAD`) sehingga pesan galatnya menyebut sebabnya — misalnya `stockfish-19-lite-single.wasm menjawab HTTP 404`. Worker yang sama sekali tidak bersuara dicoba ulang sekali secara otomatis, batas waktunya dihitung dari keaktifan mesin (bukan satu angka mati), dan panel galat menyediakan tombol **Coba lagi**. Gejala paling umum: halaman dibuka lewat `file://` (harus HTTP/HTTPS), berkas `.wasm` tidak ikut terunggah, atau server tidak mengirim `application/wasm`.

## Cara pasang di GitHub Pages

1. Unggah ketiga file ke repository ini.
2. Buka Settings, lalu Pages.
3. Pilih Deploy from a branch, branch `main`, folder `/ (root)`, lalu Save.
4. Buka `https://USERNAME.github.io/NAMA-REPO/`.

Kalau muncul pesan **"Stockfish gagal dimuat"** atau **"Stockfish gagal"**, berarti berkas mesin tidak ditemukan atau gagal dijalankan. Periksa nama file dan pastikan `.wasm` ikut terunggah.

## Menjalankan di komputer sendiri

Jangan buka `index.html` dengan klik dua kali, karena browser memblokir Worker dari `file://`. Jalankan server lokal di folder ini:

```
python -m http.server 8000
```

Lalu buka `http://localhost:8000`.

## Kredit dan lisensi

- **Pembuat** — Ardi.
- **Kode aplikasi** (`index.html`) — MIT, lihat [`LICENSE`](LICENSE).
- **Mesin** — [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 Lite oleh Nathan Rugg dan para kontributor Stockfish, **GPL-3.0**. Berkas `stockfish-*.js` dan `stockfish-*.wasm` di repo ini tunduk pada GPL-3.0, bukan MIT; teks lisensi lengkapnya ada di [`LICENSE-GPL-3.0`](LICENSE-GPL-3.0).
- **Bidak** — Cburnett oleh [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett), **GPLv2+**, dimuat dari [`lichess-org/lila` → `public/piece/cburnett`](https://github.com/lichess-org/lila/tree/master/public/piece/cburnett) lewat jsDelivr.
- **Validasi dan penguraian PGN** — [chess.js](https://github.com/jhlywa/chess.js) 0.10.3 oleh Jeff Hlywa (BSD-2-Clause), dimuat dari cdnjs.
- **Font** — [DM Sans](https://fonts.google.com/specimen/DM+Sans) (SIL Open Font License 1.1), dimuat dari Google Fonts.
- **Pola papan dan koordinat** — diadaptasi dari [chessboard.js](https://github.com/oakmac/chessboardjs) © Chris Oakman (MIT).
