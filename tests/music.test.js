'use strict';
/* Soundtrack latar: alat manifest + pemutar yang dorman.

   Dua hal yang dijaga di sini:
   1. `tools/build-music.js` hanya menerima berkas yang benar-benar audio,
      mengurutkannya, dan menulis manifest yang sama setiap kali dijalankan.
   2. `src/15-music.js` tidak menyentuh apa pun saat manifest kosong (tanpa
      tombol, tanpa <audio>, tanpa unduhan), dan saat ada trek: tombol ♪
      muncul, on/off bekerja, trek bergiliran, pilihan diingat, dan pemutaran
      yang diblokir peramban tidak meninggalkan tombol menyala palsu. */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const H = require('./lib/harness');
const { ok, done } = H.reporter();
const sleep = H.sleep;

const ROOT = H.ROOT;
const musicDir = path.join(ROOT, 'assets', 'music');

/* ---------- 1. folder & manifest ikut repo ---------- */
ok(fs.existsSync(musicDir), 'folder assets/music ada');
ok(fs.existsSync(path.join(musicDir, 'README.md')), 'ada petunjuk di dalam folder musik');
const readme = fs.readFileSync(path.join(musicDir, 'README.md'), 'utf8');
ok(/lisensi|Lisensi/.test(readme), 'petunjuk menyebut soal lisensi');
ok(/npm run musik/.test(readme), 'petunjuk menyebut cara membangun manifest');

const manifes = JSON.parse(fs.readFileSync(path.join(musicDir, 'manifest.json'), 'utf8'));
ok(Array.isArray(manifes.tracks), 'manifest musik berisi array tracks', typeof manifes.tracks);
const trekSah = manifes.tracks.every((t) => t && typeof t.file === 'string' && !/[/\\]/.test(t.file) && t.title && t.bytes > 0);
ok(trekSah, 'setiap trek punya nama berkas polos, judul, dan ukuran');
const mp3Ada = fs.readdirSync(musicDir).some((f) => /\.(mp3|m4a|ogg)$/i.test(f));
ok(mp3Ada || manifes.tracks.length === 0, 'manifest kosong selama belum ada berkas musik', manifes.tracks.length);

/* Setiap trek yang tercatat harus benar-benar ada, utuh, dan audio sungguhan. */
const M0 = require('../tools/build-music.js');
for (const t of manifes.tracks) {
  const full = path.join(musicDir, t.file);
  const ada = fs.existsSync(full);
  ok(ada, 'berkas trek ada di folder: ' + t.file);
  if (!ada) continue;
  ok(fs.statSync(full).size === t.bytes, 'ukuran di manifest sama dengan berkas: ' + t.file, [t.bytes, fs.statSync(full).size]);
  ok(M0.audioKind(full, path.extname(t.file).toLowerCase()) === 'ok', 'berkas benar-benar audio: ' + t.file);
  ok(t.title && t.title.length > 0 && !/_/.test(t.title), 'judul rapi (tanpa garis bawah): ' + t.title);
}
const totalMusik = manifes.tracks.reduce((n, t) => n + (t.bytes || 0), 0);
ok(totalMusik < 30 * 1024 * 1024, 'total musik masih di bawah 30 MB', (totalMusik / 1048576).toFixed(1) + ' MB');
try {
  execFileSync(process.execPath, [path.join(ROOT, 'tools/build-music.js'), '--check'], { encoding: 'utf8', stdio: 'pipe' });
  ok(true, 'manifest di repo sinkron dengan isi folder (npm run musik sudah dijalankan)');
} catch (e) {
  ok(false, 'manifest di repo sinkron dengan isi folder (npm run musik sudah dijalankan)');
}

/* ---------- 2. alat pemindai ---------- */
const M = require('../tools/build-music.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'caturlab-musik-'));
fs.mkdirSync(path.join(tmp, 'assets', 'music'), { recursive: true });
const dir = path.join(tmp, 'assets', 'music');
const tulis = (nama, isi) => fs.writeFileSync(path.join(dir, nama), isi);
const id3 = () => Buffer.concat([Buffer.from('ID3'), Buffer.alloc(5), Buffer.alloc(6000, 1)]);
const frame = () => Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), Buffer.alloc(6000, 2)]);
tulis('10 - Penutup.mp3', id3());
tulis('2 - Tengah.mp3', frame());
tulis('01 - Awal.mp3', id3());
tulis('bukan-audio.mp3', Buffer.from('ini teks biasa, bukan mp3 sama sekali'));
tulis('terlalu-kecil.mp3', Buffer.from('ID3'));
tulis('skrip.txt', Buffer.from('bukan musik'));
fs.writeFileSync(path.join(dir, 'kredit.json'), JSON.stringify({ '01 - Awal.mp3': { title: 'Awal', credit: 'Ardi — CC0' } }));

const hasil = execFileSync(process.execPath, [path.join(ROOT, 'tools/build-music.js'), '--dir', dir, '--out', path.join(dir, 'manifest.json')], { encoding: 'utf8' });
ok(/Soundtrack: 3 trek/.test(hasil), 'tiga berkas audio lolos pemeriksaan', hasil.trim().slice(0, 120));
ok(/bukan-audio\.mp3/.test(hasil) && /terlalu-kecil\.mp3/.test(hasil), 'berkas palsu dilaporkan ditolak', hasil);

const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
ok(m.tracks.length === 3, 'manifest memuat tiga trek', m.tracks.length);
ok(m.tracks[0].file === '01 - Awal.mp3' && m.tracks[1].file === '2 - Tengah.mp3' && m.tracks[2].file === '10 - Penutup.mp3',
  'urutan mengikuti nama berkas secara alami (1, 2, 10)', m.tracks.map((t) => t.file).join(' | '));
ok(m.tracks[0].title === 'Awal' && m.tracks[0].credit === 'Ardi — CC0', 'judul & kredit dari kredit.json dipakai', JSON.stringify(m.tracks[0]));
ok(m.tracks[1].title === '2 - Tengah', 'tanpa kredit, judul diambil dari nama berkas', m.tracks[1].title);
ok(m.tracks.every((t) => t.type === 'audio/mpeg' && t.bytes > 4000), 'tipe & ukuran tercatat');
ok(typeof m.generated === 'string' && !Number.isNaN(Date.parse(m.generated)), 'cap waktu pembuatan ada');

const cap1 = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).generated;
execFileSync(process.execPath, [path.join(ROOT, 'tools/build-music.js'), '--dir', dir, '--out', path.join(dir, 'manifest.json')], { encoding: 'utf8' });
const cap2 = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).generated;
ok(cap1 === cap2, 'menjalankan ulang tidak mengubah cap waktu (tidak ada commit kosong)', [cap1, cap2]);

const cek = (args) => {
  try { execFileSync(process.execPath, [path.join(ROOT, 'tools/build-music.js')].concat(args), { encoding: 'utf8', stdio: 'pipe' }); return 0; }
  catch (e) { return e.status; }
};
ok(cek(['--check', '--dir', dir, '--out', path.join(dir, 'manifest.json')]) === 0, '--check lulus tepat setelah dibangun');
fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ generated: null, tracks: [] }));
ok(cek(['--check', '--dir', dir, '--out', path.join(dir, 'manifest.json')]) === 1, '--check gagal bila manifest basi');
ok(M.audioKind(path.join(dir, 'bukan-audio.mp3'), '.mp3') !== 'ok', 'pemeriksa membaca isi berkas, bukan ekstensi');
ok(M.audioKind(path.join(dir, '10 - Penutup.mp3'), '.mp3') === 'ok', 'header ID3 diterima');
ok(M.pretty('between_the_wood_and_board.mp3') === 'Between the Wood and Board', 'nama berkas jadi judul yang enak dibaca', M.pretty('between_the_wood_and_board.mp3'));
ok(M.pretty('the_end_of_time.mp3') === 'The End of Time', 'kata sambung pendek tetap kecil', M.pretty('the_end_of_time.mp3'));
ok(M.pretty('02 - Lagu_Tenang.mp3') === '02 - Lagu Tenang', 'nomor urut dan tanda hubung dipertahankan', M.pretty('02 - Lagu_Tenang.mp3'));
ok(M.same({ tracks: [1] }, { tracks: [1] }) && !M.same({ tracks: [1] }, { tracks: [] }), 'pembanding manifest mengabaikan cap waktu');

/* ---------- 2b. alur GitHub: unggah MP3 -> manifest -> tombol muncul ---------- */
const wfPath = path.join(ROOT, '.github', 'workflows', 'music.yml');
ok(fs.existsSync(wfPath), 'ada alur GitHub untuk membangun manifest otomatis');
const wf = fs.existsSync(wfPath) ? fs.readFileSync(wfPath, 'utf8') : '';
ok(/on:\s*\n\s*push:/.test(wf) && /'assets\/music\/\*\.mp3'/.test(wf), 'alur dipicu saat MP3 masuk ke assets/music', (wf.match(/paths:[\s\S]{0,220}/) || [''])[0].slice(0, 80));
ok(!/assets\/music\/\*\*/.test(wf), 'pemicu dibatasi ke berkas audio, bukan seluruh folder (mencegah berulang)');
ok(/node tools\/build-music\.js/.test(wf), 'alur menjalankan pemindai yang sama dengan npm run musik');
ok(/contents: write/.test(wf), 'alur diberi izin menulis hanya untuk menyimpan manifest');
ok(/git diff --quiet -- assets\/music\/manifest\.json/.test(wf), 'alur berhenti bila manifest tidak berubah');
ok(/git add assets\/music\/manifest\.json/.test(wf), 'yang di-commit hanya manifest, bukan berkas audio lain');
ok(/workflow_dispatch/.test(wf), 'alur bisa dijalankan manual dari tab Actions');

/* ---------- 3. pemutar: dorman tanpa trek ---------- */
(async () => {
const kosong = H.makeDom({
  fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ generated: null, tracks: [] }) })
});
await sleep(30);
ok(kosong.document.getElementById('music') === null, 'tanpa trek: tidak ada tombol musik di kepala halaman');
ok(kosong.document.querySelector('audio') === null, 'tanpa trek: tidak ada elemen audio dibuat');
ok(kosong.eval('Music.tracks.length') === 0, 'tanpa trek: daftar lagu kosong', kosong.eval('Music.tracks.length'));
ok(kosong.eval('Music.siap') === false, 'tanpa trek: pemutar tidak siap');

/* ---------- 4. pemutar: on/off, giliran trek, dan blokir peramban ---------- */
function audioStub(state) {
  return class FakeAudio {
    constructor() { this.volume = 0; this.src = ''; this.paused = true; this.listeners = {}; state.made++; }
    addEventListener(k, fn) { (this.listeners[k] = this.listeners[k] || []).push(fn); }
    fire(k) { (this.listeners[k] || []).forEach((fn) => fn({})); }
    play() { this.paused = false; state.play++; return state.block ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve(); }
    pause() { this.paused = true; state.pause++; }
  };
}
const duaTrek = {
  generated: '2026-12-22T00:00:00.000Z',
  tracks: [{ file: '01 - Awal.mp3', title: 'Awal', credit: 'Ardi — CC0', bytes: 6000, type: 'audio/mpeg' }, { file: '02 - Akhir.mp3', title: 'Akhir', bytes: 6000, type: 'audio/mpeg' }]
};

{
  const state = { made: 0, play: 0, pause: 0, block: false };
  const w = H.makeDom({
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(duaTrek) }),
    beforeParse(win) { win.MUSIC_FADE_MS = 20; win.Audio = audioStub(state); }
  });
  await sleep(40);
  const btn = w.document.getElementById('music');
  ok(!!btn, 'dengan trek: tombol ♪ muncul');
  ok(btn && btn.parentNode.classList.contains('tools'), 'tombol masuk ke kelompok alat di kepala halaman');
  ok(btn && btn.getAttribute('aria-pressed') === 'false', 'mulai dalam keadaan mati (tidak autoplay)');
  ok(state.play === 0, 'belum ada pemutaran sebelum ditekan', state.play);
  ok(w.eval('Music.tracks.length') === 2, 'dua trek terbaca dari manifest', w.eval('Music.tracks.length'));

  btn.click();
  await sleep(60);
  ok(btn.getAttribute('aria-pressed') === 'true', 'satu klik menyalakan musik');
  ok(state.play === 1, 'Audio.play dipanggil sekali', state.play);
  const au = w.document.querySelector('audio') || null;
  ok(w.eval('Music.on') === true, 'status internal menyala');
  ok(w.eval('Music.judul') === 'Awal', 'trek pertama dipakai', w.eval('Music.judul'));

  /* trek berikutnya otomatis */
  w.eval('Music.berikut()');
  await sleep(30);
  ok(w.eval('Music.judul') === 'Akhir', 'ended/berikut berpindah ke trek kedua', w.eval('Music.judul'));
  w.eval('Music.berikut()');
  await sleep(30);
  ok(w.eval('Music.judul') === 'Awal', 'setelah trek terakhir kembali ke trek pertama', w.eval('Music.judul'));

  btn.click();
  await sleep(80);
  ok(btn.getAttribute('aria-pressed') === 'false', 'klik kedua mematikan musik');
  ok(state.pause >= 1, 'audio dijeda saat dimatikan', state.pause);
  ok(w.localStorage.getItem('caturlab.music') === 'off', 'pilihan disimpan (off)', w.localStorage.getItem('caturlab.music'));

  btn.click();
  await sleep(40);
  ok(btn.getAttribute('aria-pressed') === 'true', 'bisa dinyalakan lagi setelah dimatikan');
  ok(w.localStorage.getItem('caturlab.music') === 'on', 'pilihan disimpan (on)', w.localStorage.getItem('caturlab.music'));

  /* kredit musik ikut muncul di modal kredit, bukan tersembunyi di repo */
  w.eval("Music.tracks[0].credit") ;
  w.document.getElementById('credits').click();
  const isi = w.document.getElementById('modalBody').textContent;
  ok(/Soundtrack latar/.test(isi), 'modal kredit menyebut soundtrack saat ada trek', isi.slice(0, 80));
  ok(/Awal/.test(isi) && /CC0/.test(isi), 'judul & lisensi trek tampil di modal kredit');
}

{
  /* peramban menolak play() → tombol tidak boleh menyala palsu */
  const state = { made: 0, play: 0, pause: 0, block: true };
  const w = H.makeDom({
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(duaTrek) }),
    beforeParse(win) { win.MUSIC_FADE_MS = 20; win.Audio = audioStub(state); }
  });
  await sleep(40);
  const btn = w.document.getElementById('music');
  btn.click();
  await sleep(60);
  ok(btn.getAttribute('aria-pressed') === 'false', 'play yang ditolak mengembalikan tombol ke mati');
  ok(w.eval('Music.on') === false, 'status internal ikut mati', w.eval('Music.on'));
  ok(w.localStorage.getItem('caturlab.music') === 'off', 'pilihan gagal tidak disimpan sebagai on');
}

{
  /* manifest rusak / 404: tidak ada tombol, tidak ada galat halaman */
  const w = H.makeDom({ fetch: () => Promise.resolve({ ok: false, status: 404 }) });
  await sleep(30);
  ok(w.document.getElementById('music') === null, 'manifest 404 tidak memunculkan tombol');
  ok((w.__errors || []).length === 0, 'manifest 404 tidak menghasilkan galat halaman', w.__errors);
}

fs.rmSync(tmp, { recursive: true, force: true });
done('all soundtrack checks passed');
})();
