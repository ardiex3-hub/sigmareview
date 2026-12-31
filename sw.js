/* Service worker CaturLab.
   Tujuan: kunjungan kedua terasa instan dan situs tetap terbuka saat luring.
   Daftar di bawah sengaja kecil (±200 KB) — wasm mesin, rekaman suara, dan
   basis data puzzle tidak diunduh lebih awal, hanya disimpan saat benar-benar
   dipakai, supaya pengguna data seluler tidak membayar untuk fitur yang belum
   dibuka.

   Strategi:
   - navigasi & berkas kerangka (html, css, skrip aplikasi): network-first,
     cache sebagai cadangan. Versi baru selalu menang saat daring, dan halaman
     tetap terbuka saat luring.
   - aset berat & jarang berubah (wasm, wav, bidak, csv, txt, vendor): cache-first,
     lalu diperbarui di latar (stale-while-revalidate).
   - permintaan lintas origin (huggingface, lichess, chess.com, jsDelivr): lewat
     apa adanya; model suara punya penyimpanannya sendiri di OPFS.
   - selain GET (mis. HEAD pemeriksaan mesin) dan permintaan Range: lewat. */

const VERSI = 'caturlab-2026-12-24.6';

const KERANGKA = [
  './',
  './index.html',
  './assets/app.css',
  './vendor/chess-0.10.3.js',
  './src/01-ui.js',
  './src/02-analysis.js',
  './src/03-board.js',
  './src/04-live.js',
  './src/05-book.js',
  './src/06-branch.js',
  './src/07-view.js',
  './src/08-training.js',
  './src/09-import.js',
  './src/10-coach.js',
  './src/11-menu.js',
  './src/12-puzzle.js',
  './src/13-voice.js',
  './src/15-music.js',
  './src/16-gerak.js',
  './src/17-papan.js',
  './src/18-penilai.js',
  './assets/pieces/wP.svg',
  './assets/pieces/wN.svg',
  './assets/pieces/wB.svg',
  './assets/pieces/wR.svg',
  './assets/pieces/wQ.svg',
  './assets/pieces/wK.svg',
  './assets/pieces/bP.svg',
  './assets/pieces/bN.svg',
  './assets/pieces/bB.svg',
  './assets/pieces/bR.svg',
  './assets/pieces/bQ.svg',
  './assets/pieces/bK.svg',
  './assets/music/manifest.json',
  './assets/maou.svg',
  './favicon.svg'
];

/* Berkas besar: disimpan saat dipakai, tidak diunduh di muka. */
const BERAT = /\.(?:wasm|wav|mp3|ogg|csv|txt)$|\/vendor\/piper\//;

const segar = (req) => fetch(req).then((res) => {
  if (res && res.ok && res.type === 'basic') {
    const salinan = res.clone();
    caches.open(VERSI).then((c) => c.put(req, salinan)).catch(() => {});
  }
  return res;
});

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSI)
      .then((c) => c.addAll(KERANGKA))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((kunci) => Promise.all(kunci.filter((k) => k !== VERSI).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;

  const url = new URL(req.url);

  /* Navigasi: utamakan jaringan supaya versi baru langsung terpakai. */
  if (req.mode === 'navigate') {
    e.respondWith(
      segar(req).catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  if (url.origin !== self.location.origin) return; /* lintas origin: lewati */

  if (BERAT.test(url.pathname)) {
    /* Aset berat: cache-first, diperbarui di latar. */
    e.respondWith(
      caches.match(req).then((hit) => {
        const ambil = segar(req);
        if (hit) { e.waitUntil(ambil.catch(() => {})); return hit; }
        return ambil;
      })
    );
    return;
  }

  /* Kerangka: jaringan dulu, cache sebagai jaring pengaman saat luring. */
  e.respondWith(segar(req).catch(() => caches.match(req)));
});
