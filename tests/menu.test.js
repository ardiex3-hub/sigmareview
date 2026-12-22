'use strict';
/* Menu utama: markup, buka/tutup panel di layar sempit, dan tujuan tiap butir
   (review, latihan, laporan, impor, panduan). Dijalankan di halaman asli. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();
const sleep = H.sleep;
const w = H.makeDom({});

(async () => {
  const doc = w.document;
  const $ = id => doc.getElementById(id);
  const nav = $('siteMenu');
  const trigger = $('menuBtn');
  const header = doc.querySelector('header');
  const items = nav ? [...nav.querySelectorAll('button[data-go]')] : [];

  /* ---------- markup ---------- */
  ok(!!nav, 'ada elemen <nav id="siteMenu">');
  ok(nav && nav.getAttribute('aria-label') === 'Menu utama', 'nav punya label untuk pembaca layar');
  ok(!!trigger, 'ada tombol burger #menuBtn');
  ok(trigger && trigger.getAttribute('aria-controls') === 'siteMenu', 'tombol menunjuk ke nav (aria-controls)');
  ok(trigger && trigger.getAttribute('aria-expanded') === 'false', 'tombol mulai dalam keadaan tertutup');
  ok(items.length === 6, 'enam butir menu', items.map(b => b.dataset.go).join(','));
  const labels = items.map(b => b.textContent.trim());
  ok(JSON.stringify(labels) === JSON.stringify(['Review', 'Puzzle', 'Latihan', 'Laporan', 'Impor', 'Panduan']), 'label butir sesuai', labels.join(' | '));
  ok(items.every(b => b.querySelector('svg.icon')), 'setiap butir punya ikon inline (bukan emoji/gambar jaringan)');
  ok(names(items) === 6, 'tidak ada id ganda di dalam menu');

  function names(list) { return new Set(list.map(b => b.dataset.go)).size; }

  /* ---------- buka & tutup ---------- */
  trigger.click();
  ok(header.classList.contains('menuOpen'), 'klik burger membuka panel');
  ok(trigger.getAttribute('aria-expanded') === 'true', 'aria-expanded ikut berubah');
  ok(!doc.querySelector('.menuScrim').hidden, 'lapisan gelap muncul supaya klik di luar menutup');
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok(!header.classList.contains('menuOpen'), 'Escape menutup panel');
  ok(trigger.getAttribute('aria-expanded') === 'false', 'aria-expanded kembali false');
  ok(doc.querySelector('.menuScrim').hidden, 'lapisan gelap ikut hilang');

  trigger.click();
  doc.querySelector('.menuScrim').click();
  ok(!header.classList.contains('menuOpen'), 'klik di luar menutup panel');

  /* ---------- butir tanpa game ---------- */
  ok($('home') && !$('home').hidden, 'beranda tampil saat aplikasi dibuka');
  items.find(b => b.dataset.go === 'import').click();
  ok(!$('home').hidden, 'butir Impor kembali ke beranda');
  await sleep(90);
  ok(doc.activeElement === $('pgn'), 'kolom PGN langsung siap diketik', doc.activeElement && doc.activeElement.id);
  ok(!header.classList.contains('menuOpen'), 'menu menutup setelah butir dipilih');

  items.find(b => b.dataset.go === 'report').click();
  ok(!$('home').hidden, 'Laporan tanpa game tetap di beranda');
  ok(/Belum ada game/.test($('importMsg').textContent), 'ada penjelasan jujur mengapa belum bisa', $('importMsg').textContent);

  items.find(b => b.dataset.go === 'guide').click();
  ok($('modal').open === true || $('modal').hasAttribute('open'), 'butir Panduan membuka dialog panduan', $('modalTitle').textContent);

  /* ---------- keadaan aktif ---------- */
  const active = () => items.filter(b => b.getAttribute('aria-current') === 'page').map(b => b.dataset.go);
  ok(JSON.stringify(active()) === JSON.stringify(['import']), 'butir Impor ditandai aktif di beranda', active().join(','));

  /* ---------- puzzle: halaman sendiri, tanpa game ---------- */
  items.find(b => b.dataset.go === 'puzzle').click();
  await sleep(20);
  ok(!$('puzzles').hidden, 'butir Puzzle membuka halaman puzzle');
  ok($('home').hidden, 'beranda ditutup saat puzzle dibuka');
  ok(JSON.stringify(active()) === JSON.stringify(['puzzle']), 'penanda aktif pindah ke Puzzle', active().join(','));
  items.find(b => b.dataset.go === 'import').click();
  await sleep(20);
  ok($('puzzles').hidden && !$('home').hidden, 'butir Impor menutup halaman puzzle');

  w.eval(`show('result')`);
  await sleep(20);
  ok(JSON.stringify(active()) === JSON.stringify(['review']), 'penanda pindah ke Review saat halaman hasil tampil', active().join(','));

  /* ---------- papan tombol ---------- */
  trigger.click();
  const first = items[0];
  ok(doc.activeElement === first, 'fokus masuk ke butir pertama saat panel dibuka');
  const down = new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true });
  nav.dispatchEvent(down);
  ok(doc.activeElement === items[1], 'panah bawah pindah ke butir berikutnya', doc.activeElement && doc.activeElement.dataset.go);
  nav.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
  ok(doc.activeElement === first, 'panah atas kembali ke butir sebelumnya');
  nav.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
  ok(doc.activeElement === items[items.length - 1], 'tombol End ke butir terakhir');
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  /* ---------- dengan game yang sudah dianalisis ---------- */
  const SAMPLE = '[White "Putih"]\n[Black "Hitam"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1/2-1/2';
  const chess = new H.Chess();
  chess.load_pgn(SAMPLE, { sloppy: true });
  const moves = chess.history({ verbose: true });
  const probe = new H.Chess();
  const positions = [{ fen: probe.fen(), cp: 20, best: 'e2e4', pv: ['e2e4'], mat: 0 }];
  for (const m of moves) { probe.move(m); positions.push({ fen: probe.fen(), cp: 20, best: m.from + m.to, pv: [m.from + m.to], mat: 0 }); }
  moves.forEach(m => { m.label = 1; m.loss = 0; m.acc = 96; m.best = m.from + m.to; });
  w.eval(`moves=${JSON.stringify(moves)};positions=${JSON.stringify(positions)};current=1;`);

  const train = items.find(b => b.dataset.go === 'train');
  train.click();
  await sleep(30);
  ok(!$('training').hidden, 'butir Latihan membuka halaman latihan');
  ok($('setup') && !$('setup').hidden, 'latihan mulai dari tahap pemilihan sisi');
  ok(JSON.stringify(active()) === JSON.stringify(['train']), 'penanda aktif pindah ke Latihan', active().join(','));

  items.find(b => b.dataset.go === 'review').click();
  await sleep(30);
  ok($('training').hidden, 'keluar dari latihan menutup halamannya');
  ok(!$('result').hidden, 'butir Review kembali ke halaman hasil');
  ok(JSON.stringify(active()) === JSON.stringify(['review']), 'penanda aktif kembali ke Review');

  items.find(b => b.dataset.go === 'report').click();
  await sleep(30);
  ok(!$('result').hidden && $('training').hidden, 'butir Laporan menampilkan halaman hasil');

  /* ---------- pemasangan tidak berulang ---------- */
  ok(w.SiteMenu && typeof w.SiteMenu.go === 'function', 'API menu tersedia untuk penelusuran');
  ok(typeof w.SiteMenu.state === 'function' && w.SiteMenu.state() === 'review', 'state() melaporkan halaman aktif', w.SiteMenu.state());

  done('all menu checks passed');
})();
