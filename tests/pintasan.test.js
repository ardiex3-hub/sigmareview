'use strict';
/* Pintasan keyboard papan: fokus dapat hak pertama. Spasi/Enter di tombol
   berarti mengaktifkan tombol itu (dulu Spasi di tombol "Maju" malah memutar
   otomatis), dan kolom teks tidak dibajak. Panah tetap memindah langkah. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();

const w = H.makeDom({});

(async () => {
  const doc = w.document;
  const $ = id => doc.getElementById(id);
  const tekan = (el, key) => {
    const ev = new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return ev;
  };
  const berputar = () => $('play').title === 'Jeda';

  const SAMPLE = '[White "Putih"]\n[Black "Hitam"]\n\n1. e4 e5 2. Nf3 Nc6 1/2-1/2';
  const chess = new H.Chess();
  chess.load_pgn(SAMPLE, { sloppy: true });
  const moves = chess.history({ verbose: true });
  const probe = new H.Chess();
  const positions = [{ fen: probe.fen(), cp: 20, best: 'e2e4', pv: ['e2e4'], mat: 0 }];
  for (const m of moves) {
    probe.move(m);
    positions.push({ fen: probe.fen(), cp: 20, best: m.from + m.to, pv: [m.from + m.to], mat: 0 });
  }
  moves.forEach(m => { m.label = 1; m.loss = 0; m.acc = 96; m.best = m.from + m.to; });
  w.eval(`moves=${JSON.stringify(moves)};positions=${JSON.stringify(positions)};current=1;show('result');render(1)`);

  /* ---------- 1. Spasi di tombol "Maju" bukan putar otomatis ---------- */
  const next = $('next');
  ok(!!next, 'ada tombol Maju');
  next.focus();
  ok(doc.activeElement === next, 'tombol Maju bisa difokus');
  const ev1 = tekan(next, ' ');
  ok(!berputar(), 'Spasi di tombol Maju TIDAK memulai putar otomatis', $('play').title);
  ok(ev1.defaultPrevented === false, 'Spasi tidak dicegah, jadi peramban tetap menekan tombolnya');
  next.click(); /* peramban melakukan ini sendiri saat tombol aktif */
  ok(w.eval('current') === 2, 'tombol Maju tetap bekerja seperti biasa', w.eval('current'));
  w.eval('stop()');

  /* ---------- 2. Spasi di tombol Putar tidak dobel ---------- */
  const play = $('play');
  play.focus();
  const ev2 = tekan(play, ' ');
  ok(!berputar(), 'pintasan tidak menggandakan aksi tombol Putar (satu klik = satu aksi)', play.title);
  ok(ev2.defaultPrevented === false, 'Spasi di tombol Putar diteruskan ke tombol');

  /* ---------- 3. Spasi di badan halaman tetap memutar ---------- */
  const ev3 = tekan(doc.body, ' ');
  ok(ev3.defaultPrevented === true, 'pintasan Spasi tetap aktif di luar tombol');
  ok(berputar(), 'Spasi di badan halaman memulai putar otomatis', play.title);
  w.eval('stop()');

  /* ---------- 4. Kolom teks tidak dibajak ---------- */
  const input = $('importUser');
  ok(!!input, 'ada kolom username impor');
  const ev4 = tekan(input, ' ');
  ok(!berputar(), 'mengetik spasi di kolom teks tidak memutar otomatis', play.title);
  ok(ev4.defaultPrevented === false, 'spasi di kolom teks tidak dicegah');
  const ev5 = tekan(input, 'f');
  ok(ev5.defaultPrevented === false, 'huruf f di kolom teks tidak memutar papan');
  ok(w.eval('flipped') === false, 'papan tidak terbalik karena huruf f di kolom teks', w.eval('flipped'));

  /* ---------- 5. Enter di tombol diteruskan ke tombol ---------- */
  const ev6 = tekan(next, 'Enter');
  ok(ev6.defaultPrevented === false, 'Enter di tombol tidak dicegah pintasan');

  /* ---------- 6. Panah di tempat netral tetap memindah langkah ---------- */
  const sebelum = w.eval('current');
  const ev7 = tekan(doc.body, 'ArrowRight');
  ok(ev7.defaultPrevented === true, 'panah kanan dicegah agar halaman tidak ikut bergulir');
  ok(w.eval('current') === sebelum + 1, 'panah kanan memajukan satu langkah', w.eval('current'));
  tekan(doc.body, 'Home');
  ok(w.eval('current') === 0, 'tombol Home ke posisi awal', w.eval('current'));
  tekan(doc.body, 'End');
  ok(w.eval('current') === 4, 'tombol End ke posisi akhir', w.eval('current'));

  /* ---------- 7. Di beranda, pintasan papan diam ---------- */
  w.eval("show('home')");
  const ev8 = tekan(doc.body, 'ArrowRight');
  ok(ev8.defaultPrevented === false, 'tanpa review terbuka, panah tidak dicegah');
  ok(w.eval('current') === 4, 'tanpa review terbuka, langkah tidak berubah', w.eval('current'));

  done('all keyboard checks passed');
})();
