# Arsitektur CaturLab

Dokumen ini untuk kamu (dan untuk saya) saat menambah fitur. Tujuannya satu: **tahu harus menaruh kode di mana, dan apa yang bisa merusak**.

## Prinsip

1. **Tanpa build step.** Berkas yang dikirim ke GitHub Pages sama persis dengan yang ada di repo. Tidak ada bundler, tidak ada `dist/`.
2. **Skrip klasik, satu scope.** `index.html` memuat `src/*.js` sebagai `<script src>` biasa (tanpa `defer`, tanpa `type="module"`). Semua berkas berbagi **satu** scope global, sama seperti versi satu-berkas dulu. Urutan pemuatan = urutan di `index.html`.
3. **Hanya `index.html` yang berisi kerangka.** Meta/SEO/JSON-LD dan skrip tema kecil (±230 byte: membaca pilihan tersimpan sebelum halaman dilukis) tetap inline; CSS di `assets/app.css`.
4. **Setiap perubahan diverifikasi tes.** `npm test` (240+ pemeriksaan) dan CI browser.

## Peta berkas

| Berkas | Isi | Tambahkan di sini kalau… |
|---|---|---|
| `index.html` | kerangka DOM, meta, JSON-LD, skrip tema | hanya markup/meta baru |
| `assets/app.css` | seluruh gaya | gaya baru |
| `assets/maou.svg` | maskot Maou: kucing putih, SVG 96x96, tanpa rujukan jaringan | bentuk/ekspresi maskot berubah |
| `assets/pieces/` | dua belas bidak Cburnett (GPLv2+), dipakai papan, latihan, dan ilustrasi hero | mengganti set bidak |
| `vendor/chess-0.10.3.js` | chess.js 0.10.3 dari repo sendiri (BSD-2) — bukan CDN | memperbarui chess.js (uji ulang seluruh `src/`) |
| `src/15-music.js` | soundtrack latar: membaca `assets/music/manifest.json`, menambah tombol ♪ on/off, memutar trek berurutan dengan pudar volume; **dorman** saat manifest kosong (tanpa tombol, tanpa `<audio>`) | mengubah UX pemutar musik |
| `src/16-gerak.js` | gerak antarmuka: sorot mengikuti kursor/jari (`--mx`/`--my`), riak saat tombol ditekan, percikan saat puzzle/latihan berhasil, animasi masuk berjenjang tiap halaman lewat satu `MutationObserver`; semuanya hiasan — padam sendiri saat `prefers-reduced-motion` | menambah animasi pada tombol/halaman |
| `src/17-papan.js` | gerak papan & bidak: cahaya mengikuti penunjuk (`--bx`/`--by`), bidak masuk berurutan saat papan pertama terisi, kilat petak asal/tujuan, serpihan tangkapan, goyang raja saat skak, cincin promosi, guncangan skakmat; `sesudah()` memakai sidik langkah supaya gambar ulang karena memilih bidak tidak memicu efek lagi | mengubah animasi papan/bidak |
| `assets/music/` | tempat pemilik repo menaruh MP3 + `manifest.json` hasil `tools/build-music.js` | menambah/mengganti trek |
| `tools/build-music.js` | pemindai folder musik: memeriksa header audio, mengurutkan nama secara alami, menggabungkan `kredit.json`, menulis manifest (`--check` untuk CI) | mengubah aturan validasi atau format manifest |
| `sw.js` | service worker: precache kerangka ±200 KB, network-first untuk navigasi/kerangka, cache-first untuk aset berat; hanya didaftarkan di HTTPS | mengubah strategi cache atau menaikkan `VERSI` setelah mengubah kerangka |
| `src/01-ui.js` | helper DOM (`$`, `icon`), tema, `Sound` (sampel `assets/sfx/*.wav` lewat Web Audio dengan fallback sintetis), modal, TTS wrapper, state awal | helper UI umum, modal, preferensi tersimpan |
| `src/02-analysis.js` | `parse`, `analyse`, `grade`, `brilliancy`, `sacInfo`, `paintReview`, `finish`, daftar label | aturan penilaian, label baru, alur analisis |
| `src/03-board.js` | `drawBoard`, `describe`, `variation`, `coach`, `gameStats`, `gameReport`, `graph` | tampilan papan, narasi coach, isi laporan |
| `src/04-live.js` | `Live`, `paintLiveStrip`, `liveTick`, `applyLiveEval` | fitur analisis live |
| `src/18-penilai.js` | `Penilai` (18 ciri bertahap, `nilai`, `bobotEfektif`, `latih`, `ancaman`, `struktur`, `rencana`, `saran`) + `paintPenilai` yang mengisi panel #penilai | ciri posisi baru, pengali fase (`TAJAM`), struktur pion, pelatihan bobot, saran langkah |
| `src/05-book.js` | `lookupBook`, `loadBook`, `markBook` | teori/buku pembukaan |
| `src/06-branch.js` | `beginBranch`, `commitMove`, `boardClick`, promosi, keluar cabang | fitur papan interaktif & cabang |
| `src/07-view.js` | `graph`, `tab`, `render`, `go`, `stop`, pintasan keyboard | navigasi langkah/tampilan |
| `src/08-training.js` | mode latihan, `tacticalIdea`, motif, `consequence` | latihan & motif taktik |
| `src/09-import.js` | `Importer`: impor game dari akun Lichess/Chess.com (API publik, langsung dari browser), daftar game, jalan mundur bila CORS memblokir | sumber impor baru, atau integrasi API lain |
| `src/10-coach.js` | mesin catatan coach: `facts` (pembaca posisi, termasuk detail bidak tergantung dan bidak paling pasif), tabel `CXNOTE` (97 aturan konkret), `banding` (kenapa langkah mesin lebih baik), `choose` (pemilihan), `summarize` (kalimat penutup), `splitNote` (judul pendek + satu baris penjelas), `bicara` (transliterasi narasi suara: petak & angka jadi kata), `coachNotes` (HTML + kalimat suara) | menambah/mengubah catatan Maou |
| `src/11-menu.js` | menu utama: buka/tutup panel di layar sempit, `aria-current` mengikuti bagian yang terlihat, tujuan tiap butir | menambah butir menu atau mengubah tujuannya |
| `src/12-puzzle.js` | mode puzzle: `parseCsv` (membaca `puzzles.csv`), `prepare` (menormalkan baris: FEN sebelum langkah lawan → posisi giliran penyelesai), `fromApi` (bentuk `/api/puzzle/daily`), `buildPgn` (PGN ber-header `SetUp`/`FEN` untuk papan analisis), state papan, petunjuk, dan statistik lokal | menambah tema/petunjuk puzzle atau mengubah jembatan ke papan analisis |
| `src/13-voice.js` | suara natural: `NaturalVoice` (status `none`/`idle`/`downloading`/`loading`/`ready`/`error`), `install`/`warm`/`speak`/`stop`/`forget`, pemecahan teks per kalimat, pemutaran audio, dan `boot()` yang menyuntik modul mesin hanya bila peramban punya OPFS | mengubah UX unduhan, antrean ucapan, atau fallback |
| `src/14-voice-piper.mjs` | modul ES (bukan skrip klasik, jadi tidak ada di daftar `<script src>`): `TtsSession` dari `vendor/piper/`, `download`/`stored`/`remove` model `id_ID-news_tts-medium` | mengganti model suara atau menyetel path WASM |

Urutan itu **penting**: `01-ui.js` mendefinisikan `moves`, `positions`, `players`, `BOOK`; berkas lain memakainya saat runtime, jadi letaknya harus setelahnya.

Catatan suara natural: `index.html` memuat `<script type="importmap">` yang memetakan
`onnxruntime-web` ke CDN jsDelivr, karena `vendor/piper/piper-tts-web.js` mengimpornya
sebagai nama paket. `src/14-voice-piper.mjs` **tidak** ditautkan di `index.html`
(harness jsdom akan menjalankannya sebagai skrip klasik dan gagal), jadi berkas itu
disuntik oleh `NaturalVoice.boot()` hanya bila `navigator.storage.getDirectory` ada.
Model suara 63 MB tidak pernah masuk repo — hanya diunduh lewat `download()` saat
pengguna menekan tombol, lalu disimpan di OPFS.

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

### Pemuatan mesin dan batas waktunya

`analyse()` (`src/02-analysis.js`) memegang tiga jaminan yang diuji
`tests/engine.test.js`:

1. **Sebab, bukan tebakan.** Sebelum worker dibuat, satu `HEAD` ke
   `stockfish-19-lite-single.wasm` berjalan di latar. Hasilnya tidak memblokir
   apa pun; kalau pemeriksaan itu gagal (404, CORS, jaringan putus), kode atau
   alasannya ditempel ke pesan galat sehingga pengguna tahu berkas mana yang
   bermasalah.
2. **Satu kali coba ulang.** Worker yang tidak mengirim satu pun pesan sampai
   `ENGINE_LIMITS.retry` dicoba ulang sekali dengan worker baru — gangguan
   jaringan sesaat tidak memaksa memuat ulang halaman. Worker yang sudah
   bersuara tidak dicoba ulang (berkasnya jelas termuat).
3. **Batas waktu idle, bukan angka mati.** Pengawas berdenyut tiap
   `min(250 ms, idle/4)`: hitungan diulang setiap ada pesan dari mesin sampai
   `idle` (25 detik) tanpa kabar atau `total` (90 detik). Fase pencarian
   memakai jendela 180 detik per posisi. `window.ENGINE_LIMITS` bisa
   diperpendek dari tes.

Kegagalan mesin memanggil `fail(pesan, true)`, yang menambahkan tombol
**Coba lagi** (`#retryEngine`) — satu-satunya jalan keluar tanpa memuat ulang
halaman. Galat PGN tetap tanpa tombol karena mengulang tidak akan menolong.

## Gaya visual (design system)

`assets/app.css` disusun tiga lapis:

1. **Token** di `:root` dan `:root.dark` — warna, elevasi (`--e1..e3`), radius
   (`--r-xs..xl`), ritme (`--s1..s7`), gerak (`--ease`, `--dur`), tipografi
   (`--font`, `--fs-*`). Nama lama (`--bg`, `--paper`, `--text`, `--sub`,
   `--line`, `--green`, `--mint`, `--soft`, `--glow`, `--shadow`) dipertahankan
   supaya 300+ aturan lama tetap jalan.
2. **Lapisan penyempurnaan** (komentar besar pertama). Isinya permukaan,
   kontrol, fokus, dan gerak.
3. **Lapisan desain 2026** (komentar besar kedua, paling akhir): bahasa visual
   baru — kanvas netral `#f5f5f7`, kartu putih, kepala halaman kaca selebar
   layar, tipografi rapat, tombol utama bertinta, papan hijau-sage. Lapisan ini
   menimpa permukaan dan tipografi lapisan sebelumnya, tetapi **tidak boleh
   mengubah geometri tata letak** — grid, ukuran papan, dan tinggi komponen
   kritis (tombol utama, kepala halaman, butir menu) tetap memenuhi kontrak
   `tests/e2e/layout.spec.js` dan `menu.spec.js`.

Dokumentasi bahasa visualnya ada di [`docs/DESIGN.md`](DESIGN.md). Token yang
sama diekspor ke `docs/design-tokens.json` oleh `node tools/build-tokens.js`
(format Tokens Studio, bisa diimpor ke Figma); `tests/tokens.test.js` gagal bila
JSON itu tidak lagi sama dengan CSS.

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
terdefinisi, pasangan warna lulus WCAG AA (termasuk koordinat papan di atas
ketiga warna kotak), tangga ukuran teks dan radius naik berurutan, serta ada
`:focus-visible`, `prefers-reduced-motion`, dan target sentuh. `tests/e2e/layout.spec.js`
memeriksa luapan horizontal di 360/414/768/1280 px, ukuran target sentuh,
cincin fokus, dan kepala halaman yang menempel.

## Kinerja, protokol, dan service worker

Rincian lengkap ada di [`docs/PERFORMANCE.md`](PERFORMANCE.md). Yang perlu
diingat saat menambah fitur:

- **Jangan menambah origin baru di jalur kritis.** `chess.js` dan bidak sengaja
  disalin ke repo. Skrip pihak ketiga di `<head>` akan langsung menggagalkan
  `tests/performance.test.js`.
- **Anggaran byte dijaga tes:** jalur kritis ≤390 KB mentah / ≤134 KB gzip.
  Berkas baru yang besar harus dimuat belakangan (seperti wasm mesin, puzzle,
  buku pembukaan) atau tidak usah dibawa.
- **Service worker** menyimpan kerangka di `KERANGKA`; kalau menambah berkas
  kerangka, tambahkan juga ke daftar itu dan naikkan `VERSI`. Aset berat
  (`*.wasm`, `*.wav`, `*.csv`, `*.txt`, `vendor/piper/`) tidak perlu didaftarkan
  — polanya sudah menangkapnya.
- **MP3 soundtrack tidak ikut precache**: pola `BERAT` di `sw.js` sudah mencakup
  `*.mp3`, jadi trek hanya disimpan saat benar-benar diputar. Manifest-nya kecil
  dan ikut precache supaya daftar trek tetap terbaca saat luring.
- **CSP** ada di `<meta>` `index.html`. Kalau butuh host baru (API, CDN model),
  tambahkan ke direktif yang tepat (`connect-src` / `script-src` /
  `img-src`) **dan** ke daftar wajib di tes, supaya kebijakannya tidak melebar
  diam-diam.
- **`preconnect`** hanya untuk origin yang benar-benar dipakai di jalur kritis.
  Untuk yang situasional, tambahkan lewat JS saat dibutuhkan (contoh:
  `sambungCdn()` di `src/13-voice.js`).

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

## Catatan coach (mesin komentar)

Panel coach bukan cuma satu kalimat nilai. `src/10-coach.js` menambahkan
**118 aturan komentar** dalam **15 kategori** yang dibaca dari posisi dan dari
langkah yang baru terjadi—bukan templat acak.

**Kebijakan isi catatan (berlaku untuk semua penambahan).** Catatan harus menyebut
benda nyata di papan: bidak apa, di petak mana, diserang siapa, berapa pion
nilainya. Kalimat yang bisa ditempel di posisi mana pun (*"perbaiki bidak
terburuk"*, *"perhatikan ancaman lawan"*) hanya boleh muncul kalau ia menyebut
bidak atau petak yang dimaksud. Teks tampilan boleh memakai petak dan angka;
narasi suara wajib lewat `bicara()` supaya yang terdengar tetap kata utuh
("c5" -> "ce lima", "0,4" -> "nol koma empat"). `tests/coach.test.js` menjaga
aturan ini: minimal 85% catatan dalam satu permainan harus menyebut bidak,
petak, atau angka, dan tidak boleh ada petak mentah di narasi suara.

Empat lapisan yang saling melengkapi:

| Lapisan | Kategori | Isi |
|---|---|---|
| keadaan papan | materi, bidak, ringan, benteng, raja, taktik, fase, rencana, teknik, nilai, pelajaran | keunggulan materi, struktur pion, bidak buruk, keselamatan raja, motif taktik |
| **apa yang berubah** | `sekarang` | garis yang baru terbuka, pion bebas yang lahir, penyerang raja yang bertambah, materi yang berpindah, tempo yang terbuang karena bidak sama melangkah dua kali — semuanya dibandingkan dengan posisi sebelum langkah |
| **ancaman lawan** | `ancaman` | pemindai lokal: langkah skakmat, skak, taktik (garpu/skak ganda), atau tangkapan gratis yang bisa dilakukan lawan sekarang, beserta bidak dan zonanya |
| **pencari taktik** | `taktik` | langkah yang **menemukan** sesuatu, bukan menilai langkah yang sudah terjadi: semua langkah legal dicoba, motifnya dibaca, dan hanya taktik yang lolos verifikasi yang dilaporkan (lihat di bawah) |
| **banding langkah** | `banding` | untuk langkah kurang akurat dan lebih buruk: apa yang mesin pilih (tangkapan, skak, pengembangan) dan mengapa urutannya lebih baik |
| **peta petak** | `peta` | lubang pion yang tak bisa dijaga lagi, jumlah penyerang di sekitar raja, bidak yang belum aktif |
| penutup | `nilai` | `ringkas`: satu kalimat keadaan papan di akhir daftar |

**Aliran data**

1. `facts(fen, me)` membaca posisi sekali: selisih materi per jenis bidak, pion
   berganda/terisolasi/bebas/gugus, garis terbuka & semi-terbuka, benteng di
   garis terbuka, sepasang gajah, gajah buruk, petak outpost, kuda di tepi,
   jumlah bidak yang belum keluar, rokade & perisai pion, ancaman di garis raja,
   bidak tergantung di kedua pihak, ruang, jumlah bidak berat, fase permainan,
   setengah langkah, dan keadaan pat/remis.
2. Setiap aturan berbentuk tuple `[id, kategori, bobot 1–5, fn(facts, ctx), topik]`.
   `fn` mengembalikan teks (string kosong = tidak berlaku).
3. `choose()` menyusun daftar akhir: urut bobot, **maksimal 2 per kategori** dan
   **1 per topik**, supaya tidak ada dua catatan yang mengatakan hal sama
   (misalnya raja lawan di tengah vs belum rokade).
4. Hasilnya `{ html, say }`. HTML memuat 6 catatan pertama plus daftar
   tersembunyi `#maouMore` dengan tombol `#moreNotes`; `wireCoach()` menangani
   kliknya. `say` paling banyak **satu** kalimat untuk dibacakan TTS.

**Aturan agar tidak melelahkan**

- Fakta statis (rokade, sepasang gajah, jumlah bidak belum keluar) hanya
  dilaporkan **saat berubah** — dibandingkan dengan `facts` posisi sebelumnya.
- Aturan yang **hanya** membaca keadaan (tidak menyentuh `ctx`) dideteksi
  otomatis lewat `String(fn)`. Kalau aturan itu sudah berlaku juga di posisi
  sebelum langkah, bobotnya diturunkan — jadi catatan yang muncul cenderung
  yang **baru** berubah. Deteksi ini deterministik, tanpa riwayat global.
- `ctx.pm` (langkah sebelumnya dari pihak yang sama) dipakai untuk mendeteksi
  tempo yang terbuang.
- Nasihat umum (angka mesin, tempo, bidak terburuk) muncul **berkala** (`rare`),
  bukan di setiap langkah.
- Langkah buku pembukaan dibatasi 4 catatan; langkah yang mengakhiri permainan
  (skakmat/pat) memakai mode menutup: maksimal 4 catatan dan tanpa bicara
  materi/rencana.
- Teks memakai petak dan angka apa adanya; narasi suara wajib lewat `bicara()`
  supaya "c5" dan "0,4" terdengar sebagai kata. Ini dijaga `tests/coach.test.js`.

**Pencari taktik dan verifikasinya.** `taktikCari(fen, warna)` memaksa giliran
ke pihak yang dicari, mencoba **semua** langkah legal, lalu memanggil `motifs()`
dari `src/08-training.js` untuk membaca motif (skakmat, garpu, skak ganda, skak
terbuka, skak sambil mengikat, baris belakang). Tiga saringan menjaga klaimnya
jujur, karena coach yang salah menyebut taktik lebih buruk daripada coach diam:

1. **Saringan kerja** — motif hanya dibaca untuk langkah yang bisa jadi berita:
   memberi skak, menyerang ≥2 bidak bernilai ≥3, atau benteng/menteri masuk
   baris belakang tempat raja lawan berdiri. Tanpa saringan ini puluhan langkah
   diam ikut diperiksa dan biayanya hampir dua kali lipat.
2. **Saringan pertukaran** (`untungTukar`, swap list 6 ply memakai `attackersOf`)
   — langkah yang bidaknya tinggal dimakan dibuang. Ini yang menolak "garpu"
   yang sebenarnya hanya menjual kuda.
3. **Saringan sasaran** — garpu gugur kalau salah satu sasaran bisa memakan
   penyerang yang tidak dijaga (satu langkah menjawab dua ancaman), dan skak di
   baris belakang baru disebut taktik kalau raja lawan benar-benar terkunci oleh
   ≥2 bidaknya sendiri. `catatan uji`: `taktik-tersedia` menyebut "Langkah ini
   memakai…" bila taktiknya yang dimainkan dan "Sebelum langkah ini ada…" bila
   terlewat; `anc-taktik` mengumumkan taktik lawan sebelum terjadi.

Hasil pencarian di-cache per `fen|warna` (`TAKTIK_CACHE`, maksimal 300 entri,
dikosongkan saat penuh) supaya menelusuri riwayat bolak-balik tetap murah dan
deterministik. Biaya terukur (`tests/coach.test.js` tidak mengukurnya): ≈21 ms
rata-rata dan ≈46 ms terburuk per langkah pada Najdorf padat tanpa cache, jadi
pencarian ini dijalankan saat langkah dimainkan, bukan saat menggambar papan.

**Ketahanan**: seluruh pembacaan posisi ada di dalam `try/catch`; `safeMotifs()`
melengkapi objek langkah yang kurang (`piece`/`color`) sebelum memanggil
`motifs()` dari `src/08-training.js`. Kalau sesuatu gagal, panel tetap tampil
tanpa blok catatan — tidak pernah melempar error ke UI.

`tests/coach.test.js` (72 pemeriksaan) menguji isi katalog, kebenaran `facts`
pada FEN buatan, kebersihan bahasa, keragaman aturan yang terpakai dalam satu
permainan, larangan topik ganda, mode akhir permainan, integrasi tombol, serta
tiap lapisan baru: perubahan garis/pion bebas, deteksi ancaman tangkapan dan
skakmat, banding dengan langkah mesin, peta lubang, pendeteksi tempo, dan
pencari taktik — taktik yang ditemukan, taktik yang terlewat, serta tiga jenis
klaim palsu yang harus tetap diam (bidak terjual, garpu yang bisa dijawab satu
tangkapan, skak baris belakang tanpa pion pengunci).

## Menu utama

Kepala halaman berisi `<nav id="siteMenu">` dengan lima butir: **Review**,
**Latihan**, **Laporan**, **Impor**, **Panduan**. Tidak ada rute baru — setiap
butir memindahkan tampilan yang sudah ada:

| Butir | Perilaku |
|---|---|
| Review | `show('result')` bila ada game, kalau tidak kembali ke beranda |
| Latihan | `setupPractice()`; sesi yang sedang berjalan tidak diulang dari awal |
| Laporan | halaman hasil lalu menggulir ke `#gameReport` |
| Impor | beranda + fokus ke kolom PGN |
| Panduan | membuka dialog panduan yang sudah ada (`#help`) |

Aturan yang dipegang:

- **Satu sumber markup**: navigasi ditulis di `index.html` supaya ada walau
  JavaScript gagal; `src/11-menu.js` hanya mengatur perilaku.
- **Responsif tanpa ganda**: di atas 960px menu tampil mendatar di antara logo
  dan alat; di bawahnya menu disembunyikan dan `#menuBtn` (burger) membuka panel
  lipat selebar header. Batas 960px dipilih karena di bawah itu lima butir tidak
  lagi muat bersama logo dan alat — diuji luapan horizontal di Chromium pada
  900px dan 1024px.
- **Sisa ruang ditekan**: tanpa game, butir Laporan/Latihan menulis alasan di
  `#importMsg` (bukan diam saja), lalu kembali ke beranda.
- **Aksesibilitas**: `aria-expanded` + `aria-controls` pada burger, `aria-current="page"`
  pada butir aktif (disinkronkan `MutationObserver` pada atribut `hidden` tiap
  bagian), Esc menutup, panah atas/bawah/Home/End berpindah butir, fokus kembali
  ke burger setelah ditutup, dan lapisan gelap `.menuScrim` untuk klik di luar.
- **Gerak**: gulir memakai `behavior:'auto'` bila `prefers-reduced-motion`.

Diuji dua lapis: `tests/menu.test.js` (38 pemeriksaan, jsdom) untuk perilaku dan
`tests/e2e/menu.spec.js` (Chromium) untuk media query, tinggi target sentuh, dan
luapan.

## Tes

```bash
npm install
npm test                 # 13 berkas, jsdom, tanpa jaringan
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
