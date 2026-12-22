#!/usr/bin/env node
'use strict';
/* Membangun assets/music/manifest.json dari berkas musik yang ada.

   Situs tidak bisa "melihat" isi folder lewat HTTP, jadi daftar trek harus
   ditulis ke manifest. Skrip ini yang memindai folder, memeriksa setiap berkas
   benar-benar audio (bukan .mp3 yang isinya teks), lalu menulis manifest yang
   dibaca src/15-music.js.

   node tools/build-music.js                     -> pindai assets/music
   node tools/build-music.js --check             -> keluar 1 bila manifest basi
   node tools/build-music.js --dir X --out Y     -> dipakai tes
*/

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const DIR = path.resolve(ROOT, arg('dir', 'assets/music'));
const OUT = path.resolve(ROOT, arg('out', path.join(DIR, 'manifest.json')));

const EXT = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg'
};
const MIN_BYTES = 4 * 1024;
const MAX_BYTES = 24 * 1024 * 1024;

/* Cek tanda tangan berkas, bukan cuma ekstensinya. */
function audioKind(file, ext) {
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  const ascii = buf.toString('latin1');
  if (ext === '.mp3') {
    const id3 = ascii.startsWith('ID3');
    const frame = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
    return id3 || frame ? 'ok' : 'bukan MP3 (tidak ada header ID3/frame)';
  }
  if (ext === '.m4a') return ascii.slice(4, 8) === 'ftyp' ? 'ok' : 'bukan M4A (tidak ada atom ftyp)';
  if (ext === '.ogg') return ascii.startsWith('OggS') ? 'ok' : 'bukan OGG (tidak ada tanda OggS)';
  return 'format tidak dikenal';
}

/* Nama berkas -> judul yang enak dibaca: garis bawah jadi spasi, lalu huruf
   kapital di awal kata. Kata sambung pendek dibiarkan kecil ("Between the Wood
   and Board", bukan "Between The Wood And Board"). */
const KECIL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
const kapital = (kata, i) => (!kata || (/^[0-9\-–—]+$/.test(kata)) ? kata
  : i > 0 && KECIL.has(kata.toLowerCase()) ? kata.toLowerCase()
    : kata[0].toUpperCase() + kata.slice(1));
const pretty = (name) => name
  .replace(/\.[^.]+$/, '')
  .replace(/[_]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .split(' ')
  .map(kapital)
  .join(' ');

function readKredit() {
  for (const f of ['kredit.json', 'credits.json']) {
    const p = path.join(DIR, f);
    if (fs.existsSync(p)) {
      try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { console.warn('  ! ' + f + ' tidak bisa dibaca: ' + e.message); }
    }
  }
  return {};
}

function scan() {
  const hasil = { tracks: [], ditolak: [], totalBytes: 0 };
  if (!fs.existsSync(DIR)) return hasil;
  const kredit = readKredit();
  const files = fs.readdirSync(DIR)
    .filter((f) => EXT[path.extname(f).toLowerCase()])
    .sort((a, b) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }));

  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    const full = path.join(DIR, file);
    const bytes = fs.statSync(full).size;
    if (bytes < MIN_BYTES) { hasil.ditolak.push({ file, alasan: 'terlalu kecil (' + bytes + ' B) — mungkin bukan audio' }); continue; }
    if (bytes > MAX_BYTES) { hasil.ditolak.push({ file, alasan: 'terlalu besar (' + Math.round(bytes / 1048576) + ' MB, batas 24 MB)' }); continue; }
    const kind = audioKind(full, ext);
    if (kind !== 'ok') { hasil.ditolak.push({ file, alasan: kind }); continue; }
    const meta = kredit[file] || {};
    const trek = { file, title: meta.title || pretty(file), type: EXT[ext], bytes };
    if (meta.credit) trek.credit = String(meta.credit);
    hasil.tracks.push(trek);
    hasil.totalBytes += bytes;
  }
  return hasil;
}

/* Cap waktu hanya diperbarui bila isi daftar trek berubah. Dengan begitu
   menjalankan skrip ini berulang kali (atau alur GitHub Actions yang dipicu
   commit kredit) tidak menghasilkan commit kosong hanya karena waktu. */
function manifestFor(tracks, sebelumnya) {
  if (!tracks.length) return { generated: null, tracks };
  const lama = sebelumnya && Array.isArray(sebelumnya.tracks) ? sebelumnya : null;
  const generated = lama && same(lama, { tracks }) && typeof lama.generated === 'string'
    ? lama.generated
    : new Date().toISOString();
  return { generated, tracks };
}

/* Perbandingan untuk --check: cap waktu tidak ikut dibandingkan. */
const same = (a, b) => JSON.stringify(a.tracks || []) === JSON.stringify(b.tracks || []);

function main() {
  const { tracks, ditolak, totalBytes } = scan();

  if (process.argv.includes('--check')) {
    const now = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { tracks: [] };
    const want = manifestFor(tracks, now);
    if (!same(now, want)) {
      console.error('assets/music/manifest.json tidak sinkron dengan isi folder.');
      console.error('  di manifest: ' + (now.tracks || []).length + ' trek, seharusnya ' + tracks.length);
      console.error('jalankan: npm run musik');
      return 1;
    }
    console.log('manifest musik sinkron (' + tracks.length + ' trek)');
    return 0;
  }

  const sebelumnya = fs.existsSync(OUT) ? (() => { try { return JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { return null; } })() : null;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(manifestFor(tracks, sebelumnya), null, 2) + '\n');

  const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
  if (!tracks.length) {
    console.log('Belum ada musik di ' + path.relative(ROOT, DIR) + '/ — manifest ditulis kosong.');
    console.log('Situs akan tetap tanpa tombol musik sampai ada berkas.');
  } else {
    console.log('Soundtrack: ' + tracks.length + ' trek, ' + mb(totalBytes));
    for (const t of tracks) console.log('  ' + t.title + '  (' + mb(t.bytes) + ', ' + path.basename(t.file) + (t.credit ? ' — ' + t.credit : '') + ')');
    if (totalBytes > 30 * 1048576) console.log('  ! total > 30 MB: pertimbangkan bitrate lebih rendah (96–128 kbps).');
  }
  if (ditolak.length) {
    console.log('Ditolak:');
    for (const d of ditolak) console.log('  x ' + d.file + ' — ' + d.alasan);
  }
  console.log('manifest: ' + path.relative(ROOT, OUT));
  return 0;
}

if (require.main === module) process.exit(main());

module.exports = { scan, manifestFor, same, audioKind, pretty, DIR, OUT };
