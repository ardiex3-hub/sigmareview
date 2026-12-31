# Protokol & kinerja

Dokumen ini mencatat **apa yang diminta halaman, kapan, dan dari mana** — dan
angka yang dijaga tes. Semua klaim di sini punya pemeriksaan di
`tests/performance.test.js` (38 pemeriksaan), jadi kalau ada yang menyimpang,
CI gagal sebelum tayang.

## 1. Protokol yang dipakai

| Lapisan | Yang berlaku | Catatan |
| --- | --- | --- |
| Transport | HTTPS (GitHub Pages memaksa), HTTP/2 dengan multiplexing, TLS 1.2+ | tidak ada yang bisa diatur dari sisi repo; Pages sudah begini |
| Kompresi | Brotli/gzip otomatis dari Pages untuk html/css/js/svg/csv/txt | wasm & wav tidak dikompresi ulang (sudah padat) |
| Cache HTTP | `max-age` ±10 menit dari Pages | dilengkapi service worker untuk luring & instan |
| Kebijakan | `Content-Security-Policy` + `referrer` lewat `<meta>` | Pages tidak mengizinkan header kustom, jadi `<meta>` adalah jalurnya |
| Service worker | `sw.js` di root, cakupan seluruh situs | hanya didaftarkan di HTTPS |
| Resource hints | `preconnect` sesuai kebutuhan, `fetchpriority` untuk logo | lihat §4 |
| Aksesibilitas | WCAG AA (kontras, fokus, target sentuh, `prefers-reduced-motion`) | lihat `docs/DESIGN.md` |

### CSP yang dikirim

```
default-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none';
script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net;
worker-src 'self' blob:; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob: data:;
connect-src 'self' blob: data: https://lichess.org https://api.chess.com
              https://cdn.jsdelivr.net https://huggingface.co
              https://*.huggingface.co https://*.hf.co
```

Alasannya, satu per satu:

- `'wasm-unsafe-eval'` — mesin Stockfish adalah WebAssembly; tanpa izin ini
  halaman tidak bisa menganalisis sama sekali. `'unsafe-eval'` penuh **tidak**
  dibuka.
- `worker-src 'self' blob:` — mesin berjalan di Web Worker; Piper membuat
  worker dari blob.
- `'unsafe-inline'` pada skrip — `index.html` memuat skrip tema ±120 byte dan
  `importmap`. Ini satu-satunya inline yang disengaja.
- `img-src … data: blob:` — bidak SVG lokal, plus pratinjau data-URL.
- `connect-src` — API Lichess (`/api/games/user/…`, `/api/puzzle/daily`), API
  Chess.com, jsDelivr (onnxruntime-web), dan Hugging Face (model suara, termasuk
  host pengalihan `*.hf.co`).
- `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` — menutup jalur
  klasik penyuntikan.

`X-Frame-Options`, HSTS, dan `Permissions-Policy` **tidak bisa** dikirim lewat
`<meta>` dan GitHub Pages tidak mengizinkan header kustom; karena itu tidak
diklaim ada di sini.

## 2. Jalur kritis

Yang harus terunduh sebelum halaman bisa dipakai:

| Bagian | Mentah | gzip |
| --- | --- | --- |
| `index.html` | 20 KB | 6 KB |
| `assets/app.css` | 81 KB | 19 KB |
| `vendor/chess-0.10.3.js` | 46 KB | 12 KB |
| `src/*.js` (17 berkas) | 235 KB | 92 KB |
| bidak yang tampil + maskot | 5 KB | 2 KB |
| **Total** | **±391 KB** | **±132 KB** |

Anggaran yang dijaga tes: **≤393 KB mentah** dan **≤135 KB gzip**. Batas mentah
dinaikkan dari 330 KB saat lapisan estetika (aurora, kaca, garis rambut
bergradasi, bingkai papan) masuk, dan sekali lagi (360 → 390 → 393 KB, 120 → 134 → 135 KB)
saat `src/18-penilai.js` masuk: ±21 KB mentah / ±7,5 KB gzip untuk penilai
posisi yang memberi angka sekaligus alasannya, lalu tumbuh ke ±33 KB mentah
saat penilai itu belajar menyusutkan bobot antar fase, mengenali struktur pion,
dan menyarankan langkah. Kenaikan itu terukur dan
disengaja; batas tidak boleh dinaikkan tanpa alasan tertulis, dan ciri baru
sebaiknya ditambahkan di modul yang sudah ada alih-alih berkas baru. Sisa
ruang di anggaran kini hanya ±7 KB mentah / ±4 KB gzip — perlu diingat sebelum
menambah apa pun ke jalur kritis. Yang
tersisa di anggaran mentah sebaiknya untuk berkas yang bisa ditunda, bukan
untuk CSS lagi. Melewati batas berarti ada yang perlu dipecah, ditunda, atau
dibuang.

Sebelum perubahan ini jalur kritisnya lebih berat secara *waktu*, bukan byte:
satu skrip render-blocking dari **cdnjs** (DNS + TLS + unduh) harus selesai
sebelum `src/01-ui.js` berjalan, ditambah **preconnect** ke dua CDN di `<head>`
dan dua belas bidak yang diambil dari **jsDelivr** dengan pin `lila@master`.

## 3. Service worker

`sw.js` (root, cakupan penuh) memakai tiga strategi:

| Permintaan | Strategi | Alasan |
| --- | --- | --- |
| navigasi (`mode: 'navigate'`) | network-first, cache → `index.html` | versi baru selalu menang saat daring; halaman tetap terbuka saat luring |
| kerangka (`*.js`, `*.css`, `*.svg`) | network-first, cadangan cache | tidak ada versi silang: html dan skrip selalu dari generasi yang sama |
| aset berat (`*.wasm`, `*.wav`, `*.mp3`, `*.csv`, `*.txt`, `vendor/piper/`) | cache-first + revalidasi di latar | 1,8 MB wasm dan 1,2 MB puzzle tidak diunduh ulang tiap kunjungan; MP3 soundtrack juga hanya disimpan saat diputar |
| lintas origin | dilewatkan | model suara disimpan sendiri di OPFS; API selalu segar |
| non-GET & `Range` | dilewatkan | `HEAD` dipakai pemeriksaan berkas mesin |

Kerangka yang di-*precache* hanya ±200 KB (html, css, 14 skrip, 12 bidak,
maskot, favicon) — **bukan** wasm mesin, rekaman suara, atau puzzle, karena
pengguna data seluler tidak boleh membayar fitur yang belum dibuka.

`VERSI` di `sw.js` adalah nama cache. Setelah mengubah berkas kerangka, naikkan
versinya (`caturlab-YYYY-MM-DD.N`); cache lama dihapus saat aktivasi. Tanpa
menaikkannya pun, strategi network-first membuat perubahan tetap sampai saat
daring — versi hanya memastikan cache lama benar-benar dibuang.

Pendaftaran hanya terjadi bila `location.protocol === 'https:'`. Jadi tes
Playwright di `http://localhost` **tidak** menyentuh service worker, dan
`file://` tidak pernah mencobanya.

## 4. Resource hints

- `preconnect` ke jsDelivr + Hugging Face **tidak** ada di `<head>`. Keduanya
  ditambahkan `src/13-voice.js` saat tombol **Suara natural** ditekan
  (`data-preconnect="voice"`), jadi pengguna yang tidak memakai fitur itu tidak
  membayar DNS/TLS ke dua origin asing.
- Logo kepala halaman memakai `fetchpriority="high"` + `decoding="async"` dan
  punya `width`/`height` (tidak ada pergeseran tata letak).
- Ilustrasi hero memakai bidak yang sama dengan papan, jadi empat berkas itu
  sudah ada di cache saat papan pertama kali digambar.
- Pemutaran suara bidak menunggu sentuhan pertama (kebijakan autoplay peramban),
  bukan diunduh di muka.

## 5. Yang sengaja **tidak** dilakukan

- **Bundler/minifier.** Situs dikirim apa adanya; satu berkas CSS dan 13 skrip
  kecil masih lebih mudah diperiksa daripada satu bundel 250 KB. Kompresi
  ditangani Pages.
- **Font web.** Tumpukan sistem (SF Pro di Apple) berarti nol byte font dan nol
  permintaan pihak ketiga.
- **Precache wasm.** 1,8 MB terlalu besar untuk dipaksa; ia di-cache saat
  analisis pertama berjalan.
- **Autoplay musik.** `preload="none"` dan pemutaran hanya lewat ketukan pada
  tombol ♪; berkas baru diunduh saat pengguna memintanya.
- **Lighthouse di CI.** Butuh Chromium tambahan dan hasilnya bising; angka yang
  deterministik (byte, jumlah origin, kebijakan) lebih berguna sebagai gerbang.

## 6. Cara memeriksa sendiri

```bash
npm test                      # termasuk 38 pemeriksaan kinerja & protokol
node tools/build-tokens.js --check
npx playwright test tests/e2e/review.spec.js   # memastikan CSP tidak memblokir mesin asli
```

Di peramban: DevTools → Application → Service Workers (status aktif, cache
`caturlab-*`), dan tab Network saat *hard reload* untuk melihat bahwa tidak ada
permintaan ke cdnjs/jsDelivr sebelum tombol suara natural ditekan.
