'use strict';
/* Penjaga desain: kontras warna, kelengkapan token, dan aturan aksesibilitas.
   Semua ini bisa diperiksa tanpa melihat layar, jadi bisa dijalankan di setiap PR. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();

const css = H.readRel('assets/app.css');
const html = H.indexHtml();

/* ---------- util kontras (WCAG 2.1) ---------- */
const norm = hex => {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return '#' + h.toLowerCase();
};
const lum = hex => {
  const h = norm(hex);
  const ch = [0, 2, 4].map(i => parseInt(h.slice(i + 1, i + 3), 16) / 255);
  const f = c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * f(ch[0]) + 0.7152 * f(ch[1]) + 0.0722 * f(ch[2]);
};
const ratio = (a, b) => {
  const la = lum(a), lb = lum(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
};

/* ---------- ambil token per tema ---------- */
function tokens(selector) {
  const i = css.indexOf(selector);
  if (i < 0) return {};
  const start = css.indexOf('{', i), end = css.indexOf('}', start);
  const body = css.slice(start + 1, end);
  const out = {};
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+)/g)) out[m[1]] = m[2].trim();
  return out;
}
const light = tokens(':root{');
const dark = tokens(':root.dark{');

console.log('  Token: terang', Object.keys(light).length, '| gelap', Object.keys(dark).length);

/* ---------- 1. token wajib ---------- */
const requiredBoth = ['--bg', '--paper', '--text', '--sub', '--line', '--green', '--mint', '--soft',
  '--accent', '--accent-ink', '--hairline', '--glass', '--e1', '--e2', '--e3', '--ring'];
const requiredRoot = ['--r-xs', '--r-sm', '--r-md', '--r-lg', '--r-xl', '--ease', '--dur', '--dur-fast',
  '--font', '--mono', '--fs-xs', '--fs-sm', '--fs-base', '--fs-md', '--fs-lg', '--fs-xl'];
const missing = requiredBoth.filter(t => !light[t] || !dark[t]).concat(requiredRoot.filter(t => !light[t]));
ok(missing.length === 0, 'semua token desain terdefinisi (warna per tema, geometri sekali)', missing);

/* ---------- 2. setiap var() terdefinisi ---------- */
const defined = new Set(Object.keys(light).concat(Object.keys(dark)));
const inline = new Set(['--c', '--ci', // diisi per-badge oleh src/02-analysis.js
  '--mx', '--my', '--dx', '--dy', // diisi sesuai posisi penunjuk oleh src/16-gerak.js
  '--bx', '--by', '--kemiringan',
  '--lebar']); // papan, kemiringan bidak (17-papan.js), batang faktor (18-penilai.js)
const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map(m => m[1]));
const undef = [...used].filter(v => !defined.has(v) && !inline.has(v));
ok(undef.length === 0, 'tidak ada var() yang tidak terdefinisi', undef);

/* ---------- 3. kontras ---------- */
const pairs = [
  ['terang: teks / latar', light['--text'], light['--bg'], 7],
  ['terang: teks / kartu', light['--text'], light['--paper'], 7],
  ['terang: teks sekunder / kartu', light['--sub'], light['--paper'], 4.5],
  ['terang: teks sekunder / latar', light['--sub'], light['--bg'], 4.5],
  ['terang: aksen / kartu', light['--green'], light['--paper'], 4.5],
  ['terang: aksen / latar', light['--green'], light['--bg'], 4.5],
  ['terang: teks tombol utama', light['--accent-ink'], light['--accent'], 4.5],
  ['gelap: teks / latar', dark['--text'], dark['--bg'], 7],
  ['gelap: teks / kartu', dark['--text'], dark['--paper'], 7],
  ['gelap: teks sekunder / kartu', dark['--sub'], dark['--paper'], 4.5],
  ['gelap: aksen / kartu', dark['--green'], dark['--paper'], 4.5],
  ['gelap: teks tombol utama', dark['--accent-ink'], dark['--accent'], 4.5],
  ['terang: pesan galat / kartu', light['--danger'], light['--paper'], 4.5],
  ['gelap: pesan galat / kartu', dark['--danger'], dark['--paper'], 4.5],
  ['terang: chip terisi', light['--fill-ink'], light['--fill'], 4.5],
  ['gelap: chip terisi', dark['--fill-ink'], dark['--fill'], 4.5],
  /* koordinat papan: warna kotak ditulis langsung di CSS, jadi diuji eksplisit */
  ['koordinat di kotak terang', light['--sq-ink'], '#eef1ee', 4.5],
  ['koordinat di kotak gelap', light['--sq-ink'], '#7e9c92', 4.5],
  ['koordinat di kotak sorot', light['--sq-ink'], '#e6eaa4', 4.5],
  ['koordinat di kotak sorot gelap', light['--sq-ink'], '#b8c266', 4.5]
];
for (const [label, fg, bg, min] of pairs) {
  if (!/^#/.test(String(fg)) || !/^#/.test(String(bg))) {
    ok(false, label + ' (nilai bukan hex, tidak bisa diuji)', fg + ' / ' + bg);
    continue;
  }
  const r = ratio(fg, bg);
  ok(r >= min, `${label} ${r.toFixed(2)}:1 (min ${min})`);
}

/* badge: glyph putih di atas varian gelap tiap label */
const srcAnalysis = H.readRel('src/02-analysis.js');
const inkMatch = srcAnalysis.match(/colorsInk=\[([^\]]+)\]/);
ok(!!inkMatch, 'colorsInk didefinisikan di src/02-analysis.js');
if (inkMatch) {
  const inks = inkMatch[1].split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean);
  ok(inks.length === 6, 'enam warna tinta untuk enam label', inks.length);
  for (const ink of inks) ok(ratio('#ffffff', ink) >= 4.5, `badge putih di ${ink} ${ratio('#ffffff', ink).toFixed(2)}:1`);
  ok(/--ci:/.test(srcAnalysis), 'badge memakai varian tinta (--ci)');
}

/* ---------- 3b. tangga ukuran & sistem lapisan ---------- */
const num = v => parseFloat(String(v));
const ramp = ['--fs-xs', '--fs-sm', '--fs-base', '--fs-md', '--fs-lg', '--fs-xl'].map(t => num(light[t]));
ok(ramp.every((v, i) => i === 0 || v > ramp[i - 1]), 'tangga ukuran teks naik tanpa duplikat', ramp);
const radii = ['--r-xs', '--r-sm', '--r-md', '--r-lg', '--r-xl'].map(t => num(light[t]));
ok(radii.every((v, i) => i === 0 || v > radii[i - 1]), 'skala radius naik berurutan', radii);
ok(['--e1', '--e2', '--e3', '--ring', '--shadow'].every(t => light[t] && dark[t]),
  'elevasi & cincin fokus didefinisikan di kedua tema');
ok(light['--e3'].length > light['--e1'].length, 'elevasi tertinggi lebih kaya bayangannya');
ok(/--dur:\d+m?s;--dur-fast:\d+m?s/.test(css.replace(/\s/g, '')), 'ada token durasi gerak');
ok(/\.primary\{background:var\(--accent\)/.test(css.replace(/\s/g, '')), 'tombol utama memakai token aksen');
ok(/\.sq\{[^}]*color:var\(--sq-ink\)/.test(css), 'koordinat papan memakai --sq-ink');
ok(/\.siteMenu button\[aria-current=page\]/.test(css), 'butir menu aktif punya gaya sendiri');
ok(/@media \(prefers-reduced-motion:no-preference\)/.test(css), 'animasi masuk hanya bila pengguna mengizinkan');

/* ---------- 4. aturan aksesibilitas & gerak ---------- */
ok(/@media \(prefers-reduced-motion:reduce\)/.test(css), 'menghormati prefers-reduced-motion');
ok(/:focus-visible/.test(css), 'ada cincin fokus :focus-visible');
ok(/@media \(pointer:coarse\)/.test(css), 'target sentuh untuk perangkat sentuh');
ok(/position:sticky/.test(css), 'kepala halaman menempel saat menggulir');
ok(/@supports not \(\(-webkit-backdrop-filter:blur\(2px\)\) or \(backdrop-filter:blur\(2px\)\)\)/.test(css),
  'ada cadangan bila backdrop-filter tidak didukung');

/* ---------- 5. index.html: font sistem, tanpa pihak ketiga untuk font ---------- */
ok(!/fonts\.googleapis\.com/.test(html), 'tidak lagi memuat font dari Google');
ok(!/fonts\.gstatic\.com/.test(html), 'tidak ada preconnect ke gstatic');
ok(/viewport-fit=cover/.test(html), 'viewport mendukung poni (safe area)');
ok(/--font:-apple-system/.test(css), 'font utama memakai tumpukan sistem (SF Pro di Apple)');
ok(/variable-width/.test(css) === false, 'tidak ada sisa font variabel eksternal');

/* ---------- 6. struktur CSS ---------- */
ok(css.split('{').length === css.split('}').length, 'kurung CSS seimbang');
ok((css.match(/\/\* =+\n\s+LAPISAN PENYEMPURNAAN/g) || []).length === 1, 'lapisan penyempurnaan ditandai jelas');

done('all design checks passed');
