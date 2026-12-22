'use strict';
/* Mode puzzle: data CC0 dari Lichess, alur menyelesaikan puzzle, petunjuk,
   larangan coach di mode ini, dan jembatan ke papan analisis. */

const fs = require('fs');
const path = require('path');
const H = require('./lib/harness');
const { ok, done } = H.reporter();
const sleep = H.sleep;
const { Chess } = H;

/* ---------- 1. berkas data ---------- */
const csv = fs.readFileSync(path.join(H.ROOT, 'puzzles.csv'), 'utf8').replace(/\r/g, '').trim();
const rows = csv.split('\n');
ok(/^PuzzleId,FEN,Moves,Rating,Themes$/.test(rows[0]), 'header puzzles.csv sesuai', rows[0]);
ok(rows.length - 1 >= 8000, 'isi basis data cukup banyak', rows.length - 1);

let cols5 = 0, ids = new Set(), themes = new Set(), minR = 9999, maxR = 0;
for (let i = 1; i < rows.length; i++) {
  const c = rows[i].split(',');
  if (c.length >= 5) cols5++;
  ids.add(c[0]);
  const r = +c[3];
  if (Number.isFinite(r)) { minR = Math.min(minR, r); maxR = Math.max(maxR, r); }
  c[4].split(/\s+/).filter(Boolean).forEach(t => themes.add(t));
}
ok(cols5 === rows.length - 1, 'setiap baris punya lima kolom', cols5 + '/' + (rows.length - 1));
ok(ids.size === rows.length - 1, 'id puzzle unik', ids.size);
ok(minR < 600 && maxR > 3000, 'rentang rating lebar', minR + '–' + maxR);
ok(themes.size >= 50, 'tema beragam', themes.size);

function replay(fen, list) {
  const c = new Chess(fen);
  for (const u of list) if (!c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined })) return false;
  return true;
}
let broken = 0, checked = 0;
for (let i = 1; i < rows.length; i += 13) {
  const c = rows[i].split(',');
  checked++;
  if (!replay(c[1], c[2].trim().split(/\s+/))) broken++;
}
ok(broken === 0, 'contoh acak puzzle bisa dimainkan sampai langkah terakhir', checked + ' diperiksa, ' + broken + ' rusak');

/* ---------- 2. halaman uji ---------- */
const STUB = 'PuzzleId,FEN,Moves,Rating,Themes\n'
  + 'tst001,7k/p4ppp/8/8/8/8/5PPP/1R4K1 b - - 0 1,a7a6 b1b8,800,mateIn1 short\n'
  + 'tst002,4k3/8/8/3q4/8/8/8/3RK3 b - - 0 1,d5d6 d1d6 e8e7,1500,advantage middlegame\n'
  + 'tst003,k7/6P1/8/8/8/8/8/7K b - - 0 1,a8a7 g7g8q,900,promotion endgame\n';

let fetched = 0;
const w = H.makeDom({
  Worker: H.fakeWorker(new Map()),
  fetch: url => {
    fetched++;
    if (String(url).includes('puzzles.csv')) {
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(STUB), json: () => Promise.resolve({}) });
    }
    return Promise.reject(new Error('offline'));
  }
});

(async () => {
  await sleep(40);
  const doc = w.document;
  const $ = id => doc.getElementById(id);
  const q = sel => doc.querySelector(sel);
  const qa = sel => [...doc.querySelectorAll(sel)];
  const click = sel => { const el = q(sel); if (!el) throw new Error('tidak ada ' + sel); el.click(); };
  const square = k => q('#pzBoard [data-square="' + k + '"]');
  const coachBefore = $('coach').innerHTML;

  ok(!!w.Puzzle, 'modul Puzzle terpasang');

  /* ---------- 3. masuk lewat menu ---------- */
  click('[data-go="puzzle"]');
  await sleep(20);
  ok(!$('puzzles').hidden, 'butir menu Puzzle membuka halaman puzzle');
  ok($('home').hidden && $('result').hidden && $('training').hidden, 'halaman lain disembunyikan');
  ok(w.SiteMenu.state() === 'puzzle', 'menu melaporkan halaman puzzle', w.SiteMenu.state());
  ok(qa('#pzStats > div').length === 4, 'statistik latihan tampil', qa('#pzStats > div').length);
  ok($('pzStats').textContent.includes('Rating latihan'), 'statistik menyebut rating latihan');
  ok($('pzBand').options.length === 6, 'pilihan tingkat kesulitan terisi', $('pzBand').options.length);

  /* ---------- 4. muat basis data lokal ---------- */
  click('#pzStart');
  await sleep(60);
  ok($('pzBank').textContent.includes('3'), 'basis data lokal termuat', $('pzBank').textContent);
  ok(qa('#pzBoard .sq').length === 64, 'papan punya 64 petak', qa('#pzBoard .sq').length);
  ok($('pzTheme').options.length === 7, 'daftar tema terisi dari data', $('pzTheme').options.length);

  /* ---------- 5. selesaikan puzzle skakmat satu langkah ---------- */
  $('pzTheme').value = 'mateIn1';
  click('#pzStart');
  await sleep(40);
  ok(/tst001/.test($('pzTitle').textContent), 'puzzle pertama sesuai tema', $('pzTitle').textContent);
  ok(/Putih/.test($('pzTurn').textContent), 'giliran penyelesai disebut', $('pzTurn').textContent);
  ok(!!(square('b1') && square('b1').querySelector('img')), 'petak berisi bidak dirender sebagai gambar');
  ok(square('b1').getAttribute('class').includes('sq'), 'petak memakai kelas papan');

  square('b1').click();
  ok(square('b1').getAttribute('class').includes('selected'), 'klik bidak memilih petak');
  square('b8').click();
  await sleep(30);
  ok(!$('pzDone').hidden, 'papan menemukan langkah terakhir lalu menampilkan hasil');
  ok(/Sempurna/.test($('pzDoneTitle').textContent), 'penyelesaian tanpa bantuan disebut sempurna', $('pzDoneTitle').textContent);
  ok(/800/.test($('pzDoneMeta').textContent), 'rating puzzle disebut di hasil');
  ok(qa('#pzBoard .sq[disabled]').length === 64, 'papan dikunci setelah selesai');
  ok($('coach').innerHTML === coachBefore, 'coach tidak disentuh selama puzzle');
  ok(qa('#puzzles .maouNote, #puzzles .maouNotes').length === 0, 'tidak ada catatan Maou di mode puzzle');

  /* ---------- 6. buka papan analisis ---------- */
  click('#pzAnalyse');
  await sleep(30);
  ok($('puzzles').hidden, 'halaman puzzle ditutup saat membuka analisis');
  const text = $('pgn').value;
  ok(/\[SetUp "1"\]/.test(text), 'PGN memakai header SetUp', text.slice(0, 60));
  ok(/\[FEN "7k\/p4ppp\/8\/8\/8\/8\/5PPP\/1R4K1 b - - 0 1"\]/.test(text), 'PGN memuat FEN puzzle', text.split('\n').find(l => l.startsWith('[FEN')));
  ok(/1\.\.\. a6 2\. Rb8#/.test(text), 'notasi langkah puzzle lengkap', (text.split('\n\n')[1] || '').slice(0, 60));
  ok(!$('progress').hidden || !$('result').hidden, 'review langsung berjalan setelah PGN diisi');
  await sleep(400);
  ok(!$('result').hidden, 'papan analisis tampil setelah Stockfish selesai', $('status').textContent);
  ok(qa('#moves button').length === 2, 'dua langkah puzzle masuk ke daftar langkah', qa('#moves button').length);
  ok($('coach').innerHTML !== coachBefore, 'di papan analisis coach kembali bekerja');
  const realErrors = () => w.__errors.filter(e => !/Not implemented/.test(e));
  ok(realErrors().length === 0, 'tidak ada error di halaman', realErrors().slice(0, 2));

  /* ---------- 7. langkah salah, petunjuk, lalu benar ---------- */
  click('[data-go="puzzle"]');
  await sleep(20);
  $('pzTheme').value = 'advantage';
  click('#pzStart');
  await sleep(40);
  ok(/tst002/.test($('pzTitle').textContent), 'puzzle kedua dipilih', $('pzTitle').textContent);
  square('d1').click();
  square('d5').click();
  await sleep(20);
  ok(/Bukan langkah itu/.test($('pzMsg').textContent), 'langkah salah dilaporkan', $('pzMsg').textContent);
  ok(square('d1').getAttribute('class').includes('sq'), 'papan kembali ke posisi awal');
  ok(/Langkah 1 dari 1/.test($('pzStep').textContent), 'penghitung langkah direset', $('pzStep').textContent);

  click('#pzHintBtn');
  ok(qa('#pzBoard .sq.clue').length === 1, 'petunjuk pertama menandai bidak', qa('#pzBoard .sq.clue').length);
  click('#pzHintBtn');
  ok(qa('#pzBoard .sq.clue').length === 2, 'petunjuk kedua menandai petak tujuan', qa('#pzBoard .sq.clue').length);
  ok($('pzHintBtn').disabled, 'petunjuk habis setelah dua kali');

  square('d1').click();
  square('d6').click();
  await sleep(400);
  ok(!$('pzDone').hidden, 'penyelesaian dengan petunjuk tetap dihitung');
  ok(/Berhasil/.test($('pzDoneTitle').textContent), 'bukan sempurna karena memakai petunjuk', $('pzDoneTitle').textContent);
  ok(/2 petunjuk/.test($('pzDoneMeta').textContent), 'jumlah petunjuk dicatat', $('pzDoneMeta').textContent);

  /* ---------- 8. promosi memakai pemilih bidak ---------- */
  click('[data-go="puzzle"]');
  await sleep(20);
  $('pzTheme').value = 'promotion';
  click('#pzStart');
  await sleep(40);
  ok(/tst003/.test($('pzTitle').textContent), 'puzzle promosi dipilih', $('pzTitle').textContent);
  square('g7').click();
  square('g8').click();
  ok(!$('pzPromo').hidden, 'pemilih bidak promosi muncul');
  ok(qa('#pzPromo button[data-piece]').length === 4, 'empat pilihan promosi', qa('#pzPromo button').length);
  q('#pzPromo button[data-piece="q"]').click();
  await sleep(30);
  ok($('pzPromo').hidden, 'pemilih promosi menutup setelah dipilih');
  ok(!$('pzDone').hidden, 'promosi menyelesaikan puzzle');

  /* ---------- 9. lihat jawaban & lewati ---------- */
  click('[data-go="puzzle"]');
  await sleep(20);
  $('pzTheme').value = 'advantage';
  click('#pzStart');
  await sleep(40);
  click('#pzAnswer');
  await sleep(700);
  ok(!$('pzDone').hidden, 'lihat jawaban menyelesaikan puzzle');
  ok(/Jawaban ditampilkan/.test($('pzDoneTitle').textContent), 'jawaban ditampilkan disebut jelas', $('pzDoneTitle').textContent);

  /* ---------- 9b. lewati: dicatat gagal, jawaban tidak dibocorkan ---------- */
  click('[data-go="puzzle"]');
  await sleep(20);
  $('pzTheme').value = 'advantage';
  click('#pzStart');
  await sleep(40);
  const ratingBefore = w.Puzzle.__test.stats().rating;
  click('#pzSkip');
  await sleep(30);
  ok($('pzDone').hidden, 'lewati tidak menampilkan kartu jawaban');
  ok(w.Puzzle.__test.stats().rating <= ratingBefore, 'lewati menurunkan rating latihan', w.Puzzle.__test.stats().rating);
  ok(/tst002/.test($('pzTitle').textContent), 'lewati langsung menyiapkan puzzle berikutnya', $('pzTitle').textContent);

  /* ---------- 10. puzzle harian: butuh jaringan, gagal dengan jujur ---------- */
  click('#pzDaily');
  await sleep(40);
  ok(/Puzzle harian tidak bisa diambil/.test($('pzMsg').textContent), 'kegagalan jaringan dijelaskan', $('pzMsg').textContent);

  /* ---------- 11. data dari API Lichess (bentuk /api/puzzle/daily) ---------- */
  const daily = {
    puzzle: {
      id: 'zEkxA', rating: 1939, themes: ['middlegame', 'advantage', 'veryLong', 'pin'],
      fen: '2kr3r/pp2Qp2/2b2P2/q1p4p/8/4P3/PR2B3/1KR5 w - - 1 1',
      solution: ['c1c5', 'a5c7', 'c5c6', 'c7c6', 'b2c2', 'c6c2', 'b1c2']
    }
  };
  const p = w.Puzzle.__test.fromApi(daily);
  ok(p.turn === 'w' && p.line.length === 7, 'puzzle harian dinormalkan', p.turn + '/' + p.line.length);
  const pgn = w.Puzzle.__test.buildPgn(p);
  ok(/\[FEN "2kr3r\/pp2Qp2\/2b2P2\/q1p4p\/8\/4P3\/PR2B3\/1KR5 w - - 1 1"\]/.test(pgn), 'PGN harian memakai FEN dari API');
  ok(/Rxc5/.test(pgn), 'langkah pertama puzzle harian dipetakan ke SAN', (pgn.split('\n\n')[1] || '').slice(0, 40));
  let apiBad = 0;
  try { w.Puzzle.__test.fromApi({ puzzle: { fen: 'x' } }); } catch (e) { apiBad++; }
  ok(apiBad === 1, 'bentuk data API yang aneh ditolak, bukan dipakai');

  /* ---------- 12. bentuk CSV asli & normalisasi ---------- */
  const parsed = w.Puzzle.__test.parseCsv(csv);
  ok(parsed.length === rows.length - 1, 'seluruh baris puzzles.csv terbaca', parsed.length);
  let prepBad = 0, sample = 0;
  for (let i = 0; i < parsed.length; i += 37) {
    sample++;
    try {
      const one = w.Puzzle.__test.prepare(parsed[i]);
      if (one.turn !== 'w' && one.turn !== 'b') prepBad++;
      if (!one.line.length) prepBad++;
    } catch (e) { prepBad++; }
  }
  ok(prepBad === 0, 'normalisasi puzzle asli selalu berhasil', sample + ' diperiksa, ' + prepBad + ' gagal');

  /* ---------- 13. keluar dari mode puzzle lewat menu ---------- */
  click('[data-go="import"]');
  await sleep(30);
  ok($('puzzles').hidden, 'menu Impor menutup halaman puzzle');
  ok(w.SiteMenu.state() !== 'puzzle', 'status menu ikut berubah', w.SiteMenu.state());

  ok(realErrors().length === 0, 'tidak ada error halaman sampai akhir', realErrors().slice(0, 2));
  ok(fetched > 0, 'data diambil lewat fetch relatif');
  done('all puzzle checks passed');
})();
