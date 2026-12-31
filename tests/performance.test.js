'use strict';
/* Anggaran kinerja & protokol.

   Tes ini menjaga dua hal yang mudah rusak tanpa terasa:
   1. jalur kritis tetap kecil dan seluruhnya milik sendiri (tidak ada CDN yang
      harus dihubungi sebelum halaman bisa dipakai);
   2. kebijakan yang dikirim lewat <meta> — CSP dan referrer — tetap lengkap dan
      tetap mengizinkan semua yang benar-benar dipakai aplikasi (wasm, worker,
      blob audio, API Lichess/Chess.com, model suara).

   Kalau gagal, biasanya karena ada berkas baru yang besar atau origin baru yang
   ditambahkan tanpa memperbarui anggaran di bawah. */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const vm = require('vm');
const H = require('./lib/harness');
const { ok, done } = H.reporter();

const ROOT = H.ROOT;
const html = H.indexHtml();
const size = (rel) => fs.statSync(path.join(ROOT, rel)).size;
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

/* ---------- 1. jalur kritis: semua berkas milik sendiri ---------- */
const localScripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
const remoteScripts = localScripts.filter((s) => /^https?:/.test(s));
ok(remoteScripts.length === 0, 'tidak ada skrip pihak ketiga di jalur kritis', remoteScripts);
ok(localScripts.length >= 14, 'seluruh skrip aplikasi dimuat dari repo', localScripts.length);
const missing = localScripts.filter((s) => !exists(s.replace(/^\.\//, '')));
ok(missing.length === 0, 'setiap <script src> menunjuk berkas yang ada', missing);

const css = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
ok(css.length === 1 && exists(css[0].replace(/^\.\//, '')), 'gaya utama satu berkas lokal', css);

const preconnect = [...html.matchAll(/<link[^>]*rel="preconnect"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
ok(preconnect.length === 0, 'tidak ada preconnect ke CDN sebelum halaman dipakai', preconnect);

ok(!/cdnjs\.cloudflare\.com/.test(html), 'cdnjs tidak lagi dipanggil dari index.html');
ok(/vendor\/chess-0\.10\.3\.js/.test(html), 'chess.js dimuat dari repo sendiri');
ok(size('vendor/chess-0.10.3.js') < 60 * 1024, 'chess.js tetap ramping', size('vendor/chess-0.10.3.js'));

/* ---------- 2. bidak: lokal, kecil, tidak dipatok ke master ---------- */
const PIECES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
const piecesMissing = PIECES.filter((p) => !exists('assets/pieces/' + p + '.svg'));
ok(piecesMissing.length === 0, 'dua belas bidak tersedia lokal', piecesMissing);
const piecesBytes = PIECES.reduce((n, p) => n + size('assets/pieces/' + p + '.svg'), 0);
ok(piecesBytes < 24 * 1024, 'semua bidak di bawah 24 KB', Math.round(piecesBytes / 1024) + ' KB');
const pieceRefs = [...html.matchAll(/<image[^>]*href="([^"]+)"/g)].map((m) => m[1]);
ok(pieceRefs.length > 0 && pieceRefs.every((r) => r.startsWith('./assets/pieces/')), 'ilustrasi hero memakai bidak lokal', pieceRefs);
const srcFiles = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'));
const masterRefs = [...srcFiles.map((f) => 'src/' + f), 'index.html'].filter(
  (f) => /lila@master|@master\//.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))
);
ok(masterRefs.length === 0, 'tidak ada rujukan ke cabang @master (rawan berubah)', masterRefs);

/* ---------- 3. anggaran byte jalur kritis ---------- */
const critical = ['index.html', css[0].replace(/^\.\//, ''), 'vendor/chess-0.10.3.js', 'assets/maou.svg']
  .concat(srcFiles.map((f) => 'src/' + f))
  .concat(['wN', 'wP', 'bN', 'bP'].map((p) => 'assets/pieces/' + p + '.svg'));
const raw = critical.reduce((n, f) => n + size(f), 0);
const gz = critical.reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(ROOT, f)), { level: 9 }).length, 0);
/* Anggaran naik dari 360/120 ke 390/134 KB saat src/18-penilai.js masuk, lalu
   ke 393/135 KB saat catatan coach dibuat konkret: setiap catatan sekarang
   menyebut petak, nama bidak, dan angka, sehingga 10-coach.js tumbuh dari 38
   ke 47 KB dan puluhan catatan yang tumpang tindih dipangkas (118 -> 97 aturan).
   Naik lagi ke 396/136 KB saat coach mendapat pencari taktik: ia mencoba semua
   langkah legal, membaca motifnya, lalu memverifikasi pertukaran dan sasarannya
   — perilaku baru, bukan prosa (komentar justru dipangkas ±6 KB lebih dulu).
   Anggaran ini tetap anggaran: sisa ruang ±3 KB mentah, jadi berkas baru di
   jalur kritis wajib disertai pemangkasan atau alasan tertulis seperti ini. */
ok(raw < 396 * 1024, 'jalur kritis di bawah 396 KB (mentah)', Math.round(raw / 1024) + ' KB');
ok(gz < 136 * 1024, 'jalur kritis di bawah 136 KB setelah kompresi', Math.round(gz / 1024) + ' KB');

/* Batas naik dari 45 ke 48 KB saat 10-coach.js mendapat pencari taktik: satu
   berkas itu sekarang mencoba semua langkah legal, membaca motifnya, dan
   memverifikasi pertukarannya. Komentar dipangkas lebih dulu (±4 KB), tetapi
   sisanya adalah perilaku, bukan teks. Batas tetap ada supaya berkas baru tidak
   diam-diam menumpuk: lewat dari ini berarti pecah jadi modul, bukan tambah
   komentar. */
const godFiles = srcFiles.filter((f) => size('src/' + f) > 48 * 1024);
ok(godFiles.length === 0, 'tidak ada berkas skrip yang membengkak > 48 KB', godFiles);

/* ---------- 4. protokol di <head>: CSP + referrer ---------- */
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
ok(csp.length > 100, 'ada Content-Security-Policy di <head>', csp.slice(0, 60));
const wajib = {
  "default-src 'self'": 'asal bawaan dikunci ke repo sendiri',
  "object-src 'none'": 'plugin/objek asing dilarang',
  "base-uri 'self'": 'tag <base> tidak bisa dibajak',
  "form-action 'self'": 'formulir tidak bisa dikirim ke host lain',
  "'wasm-unsafe-eval'": 'WebAssembly mesin catur diizinkan',
  "worker-src 'self' blob:": 'Web Worker mesin diizinkan',
  'https://lichess.org': 'API Lichess diizinkan',
  'https://api.chess.com': 'API Chess.com diizinkan',
  'https://huggingface.co': 'unduhan model suara diizinkan'
};
const kurang = Object.keys(wajib).filter((k) => !csp.includes(k));
ok(kurang.length === 0, 'CSP memuat seluruh izin yang dipakai aplikasi', kurang);
ok(!/'unsafe-eval'/.test(csp), "CSP tidak membuka 'unsafe-eval' penuh");
ok(/referrer" content="strict-origin-when-cross-origin"/.test(html), 'Referrer-Policy dikirim lewat meta');
ok(/<meta name="viewport"[^>]*viewport-fit=cover/.test(html), 'viewport tetap siap untuk poni');

/* ---------- 5. service worker: daftar precache nyata, strategi jelas ---------- */
ok(exists('sw.js'), 'sw.js ada di root (cakupan seluruh situs)');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
try { new vm.Script(sw); ok(true, 'sw.js lolos pemeriksaan sintaks'); }
catch (e) { ok(false, 'sw.js lolos pemeriksaan sintaks', e.message); }
const versi = (sw.match(/const VERSI = '([^']+)'/) || [])[1] || '';
ok(/^caturlab-\d{4}-\d{2}-\d{2}(?:\.\d+)?$/.test(versi), 'nama cache berversi, jadi mudah dinaikkan', versi);
const daftar = (sw.match(/const KERANGKA = \[([\s\S]*?)\];/) || [])[1] || '';
const precache = [...daftar.matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(precache.length >= 25, 'kerangka yang disimpan lebih awal cukup lengkap', precache.length);
const notFound = precache.filter((p) => p !== './' && !exists(p.replace(/^\.\//, '')));
ok(notFound.length === 0, 'setiap berkas precache benar-benar ada', notFound);
const precacheBytes = precache.filter((p) => p !== './').reduce((n, p) => n + size(p.replace(/^\.\//, '')), 0);
ok(precacheBytes < 600 * 1024, 'precache tetap ringan (wasm & suara tidak dipaksa unduh)',
  Math.round(precacheBytes / 1024) + ' KB');
ok(precache.every((p) => !/^https?:/.test(p)), 'precache tidak menunjuk origin luar');
ok(precache.includes('./assets/music/manifest.json'), 'manifest soundtrack ikut precache (daftar trek terbaca saat luring)');
ok(/mp3/.test((sw.match(/const BERAT = ([^;]+);/) || [])[1] || ''), 'MP3 soundtrack tidak ikut precache (hanya saat diputar)');
ok(/req\.method !== 'GET'/.test(sw) && /range/.test(sw), 'permintaan non-GET dan Range dilewatkan');
ok(/mode === 'navigate'/.test(sw), 'navigasi ditangani terpisah (bisa luring)');
ok(/caches\.keys\(\)[\s\S]*caches\.delete/.test(sw), 'cache versi lama dibersihkan saat aktivasi');
ok(!/importScripts\(/.test(sw), 'service worker tidak mengimpor skrip luar');
ok(/url\.origin !== self\.location\.origin/.test(sw), 'permintaan lintas origin dilewatkan, tidak di-cache');

/* ---------- 6. pendaftaran hanya di HTTPS, dan di luar jalur kritis ---------- */
const ui = fs.readFileSync(path.join(ROOT, 'src/01-ui.js'), 'utf8');
ok(/location\.protocol==='https:'&&'serviceWorker' in navigator/.test(ui), 'service worker hanya didaftarkan di HTTPS');
ok(/navigator\.serviceWorker\.register\('\.\/sw\.js'\)\.catch/.test(ui), 'pendaftaran tidak pernah melempar galat');
ok(/addEventListener\('load'/.test(ui), 'pendaftaran menunggu halaman selesai dimuat (tidak berebut jaringan)');
const voice = fs.readFileSync(path.join(ROOT, 'src/13-voice.js'), 'utf8');
ok(/preconnect/.test(voice) && /data-preconnect="voice"/.test(voice), 'preconnect suara ditambahkan saat dibutuhkan saja');

/* ---------- 7. tidak ada gambar tanpa ukuran (CLS) ---------- */
const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
const tanpaUkuran = imgs.filter((t) => !/\bwidth=/.test(t) || !/\bheight=/.test(t));
ok(imgs.length > 0 && tanpaUkuran.length === 0, 'setiap <img> punya width & height', tanpaUkuran);
ok(imgs.every((t) => /decoding="async"|loading="lazy"/.test(t)), 'gambar di bawah lipatan memakai lazy/async', imgs);

done('all performance & protocol checks passed');
