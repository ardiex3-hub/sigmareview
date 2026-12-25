'use strict';
/* Grafik evaluasi: janji "klik grafik untuk melihat posisi" harus benar-benar
   jalan (dulu #graph hanya dekorasi walau kursornya pointer dan aria-label-nya
   menjanjikan klik), dan posisinya terbaca pembaca layar lewat role="slider". */

const H = require('./lib/harness');
const { ok, done } = H.reporter();

const w = H.makeDom({});

(async () => {
  const doc = w.document;
  const $ = id => doc.getElementById(id);
  const graph = $('graph');

  /* ---------- markup ---------- */
  ok(!!graph, 'ada <canvas id="graph">');
  ok(graph && graph.tagName === 'CANVAS', 'grafik berupa kanvas', graph && graph.tagName);
  ok(graph.getAttribute('role') === 'slider', 'punya peran slider untuk pembaca layar', graph.getAttribute('role'));
  ok(graph.getAttribute('tabindex') === '0', 'bisa difokus dengan Tab');

  /* ---------- siapkan permainan 8 langkah ---------- */
  const SAMPLE = '[White "Putih"]\n[Black "Hitam"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1/2-1/2';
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

  ok(w.eval('current') === 1, 'review mulai dari langkah 1');
  ok(graph.getAttribute('aria-valuemax') === '8', 'aria-valuemax = jumlah langkah', graph.getAttribute('aria-valuemax'));
  ok(graph.getAttribute('aria-valuenow') === '1', 'aria-valuenow = langkah sekarang', graph.getAttribute('aria-valuenow'));

  /* ---------- klik benar-benar melompat ---------- */
  const klik = x => {
    const ev = new w.MouseEvent('click', { clientX: x, clientY: 45, bubbles: true, cancelable: true });
    graph.dispatchEvent(ev);
    return ev;
  };

  klik(300); /* kanvas 600 px, 8 langkah -> tengah = langkah 4 */
  ok(w.eval('current') === 4, 'klik di tengah grafik melompat ke langkah 4 dari 8', w.eval('current'));
  ok(graph.getAttribute('aria-valuenow') === '4', 'aria-valuenow ikut melompat', graph.getAttribute('aria-valuenow'));
  ok($('pos').textContent === '4 / 8', 'label posisi ikut berubah', $('pos').textContent);

  klik(0);
  ok(w.eval('current') === 0, 'klik paling kiri kembali ke posisi awal', w.eval('current'));
  klik(600);
  ok(w.eval('current') === 8, 'klik paling kanan ke posisi akhir', w.eval('current'));
  ok(w.eval('current') === 8 && $('next').disabled === true, 'di akhir permainan tombol maju nonaktif');

  /* ---------- keyboard tetap jalan saat grafik difokus ---------- */
  klik(150); /* 0.25 * 8 = langkah 2 */
  ok(w.eval('current') === 2, 'klik seperempat kanvas ke langkah 2', w.eval('current'));
  graph.focus();
  ok(doc.activeElement === graph, 'grafik bisa menerima fokus');
  graph.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  ok(w.eval('current') === 3, 'panah kanan saat grafik difokus memajukan satu langkah', w.eval('current'));
  graph.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
  ok(w.eval('current') === 2, 'panah kiri memundurkan satu langkah', w.eval('current'));

  /* ---------- aman tanpa permainan ---------- */
  w.eval("moves=[];positions=[{fen:new Chess().fen(),cp:0,mat:0}];current=0;show('home');render(0)");
  let galat = null;
  try { klik(300); } catch (e) { galat = e.message; }
  ok(!galat, 'klik grafik tanpa permainan tidak melempar galat', galat);

  done('all graph checks passed');
})();
