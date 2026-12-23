'use strict';
/* Gerak bidak & seret-lepas.

   Dua hal yang dijaga:
   1. animasiPindah() menggeser bidak dari petak asalnya (bukan melompat), dan
      diam total saat pengguna memilih prefers-reduced-motion atau peramban
      tidak punya Web Animations.
   2. seretPapan() di papan analisis: menyeret bidak menjalankan langkah yang
      sama dengan klik, ketukan biasa tetap memilih, klik susulan setelah seret
      tidak dihitung dua kali, dan bayangan bidak selalu dibersihkan.

   jsdom tidak punya PointerEvent / setPointerCapture / Element.animate, jadi
   tes mengirim MouseEvent dengan nama pointer* dan menyediakan stub animate —
   persis pola yang dipakai berkas 08-training untuk papan latihan. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();
const sleep = H.sleep;

/* Papan tiruan 800×800 di titik (0,0): tiap petak 100 px. */
const PETAK = (k) => {
  const f = 'abcdefgh'.indexOf(k[0]), r = 8 - Number(k[1]);
  return { left: f * 100, top: r * 100, width: 100, height: 100, right: f * 100 + 100, bottom: r * 100 + 100, x: f * 100, y: r * 100 };
};
const TENGAH = (k) => ({ x: PETAK(k).left + 50, y: PETAK(k).top + 50 });

function withBoard(opts) {
  opts = opts || {};
  const w = H.makeDom({
    beforeParse(win) {
      win.__animasi = [];
      win.Element.prototype.animate = function (kf, o) {
        win.__animasi.push({ el: this, kf, o });
        return { finished: Promise.resolve(), cancel() {}, play() {}, pause() {} };
      };
      win.Element.prototype.getBoundingClientRect = function () {
        if (this.id === 'board' || this.id === 'pzBoard') return { left: 0, top: 0, width: 800, height: 800, right: 800, bottom: 800, x: 0, y: 0 };
        const k = this.dataset && this.dataset.square;
        if (k) return PETAK(k);
        return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 };
      };
      if (opts.reduced) win.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      if (opts.beforeParse) opts.beforeParse(win);
    }
  });
  return w;
}

const ev = (w, el, type, pt) => el.dispatchEvent(new w.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: pt.x, clientY: pt.y }));

/* ---------- 1. animasiPindah: geser dari petak asal ---------- */
{
  const w = withBoard();
  w.eval(`(()=>{
    const box=document.createElement('div');box.id='uji';
    box.innerHTML='<div class="sq" data-square="e2"></div><div class="sq" data-square="e4"><img alt="" src="x.svg"></div>';
    document.body.append(box);
  })()`);
  const box = w.document.getElementById('uji');
  const dipanggil = w.eval("animasiPindah(document.getElementById('uji'),'e2','e4')");
  ok(dipanggil === true, 'animasi dipanggil untuk langkah sah', dipanggil);
  const a = w.__animasi[0];
  ok(!!a, 'Web Animations dipakai');
  ok(a && /translate\(0px,200px\)/.test(a.kf[0].transform), 'bidak digeser dari petak asalnya (e2 -> e4 = 200 px)', a && a.kf[0].transform);
  ok(a && a.kf[a.kf.length - 1].transform === 'none', 'animasi berakhir tepat di petak tujuan');
  ok(a && a.o.duration === 200, 'durasi ringan (200 ms)', a && a.o.duration);
  ok(a && /cubic-bezier/.test(a.o.easing), 'memakai easing yang sama dengan permukaan lain');
  ok(w.eval("animasiPindah(document.getElementById('uji'),'e4','e4')") === false, 'petak sama tidak dianimasikan');
  ok(w.eval("animasiPindah(document.getElementById('uji'),'a1','e4')") === false, 'petak yang tidak ada tidak dianimasikan');
}

{
  /* prefers-reduced-motion: tidak ada gerak sama sekali */
  const w = withBoard({ reduced: true });
  w.eval(`(()=>{
    const box=document.createElement('div');box.id='uji';
    box.innerHTML='<div class="sq" data-square="e2"></div><div class="sq" data-square="e4"><img alt="" src="x.svg"></div>';
    document.body.append(box);
  })()`);
  ok(w.eval("animasiPindah(document.getElementById('uji'),'e2','e4')") === false, 'reduced-motion: animasi dilewati');
  ok(w.__animasi.length === 0, 'reduced-motion: tidak ada animasi dibuat', w.__animasi.length);
}

{
  /* peramban/jsdom tanpa Element.animate: tidak melempar galat */
  const w = H.makeDom({ beforeParse(win) { win.Element.prototype.animate = undefined; } });
  w.eval(`(()=>{
    const box=document.createElement('div');box.id='uji';
    box.innerHTML='<div class="sq" data-square="e2"></div><div class="sq" data-square="e4"><img alt="" src="x.svg"></div>';
    document.body.append(box);
  })()`);
  ok(w.eval("animasiPindah(document.getElementById('uji'),'e2','e4')") === false, 'tanpa Web Animations: aman, tanpa galat');
}

(async () => {
  /* ---------- 2. papan analisis: ketukan memilih, seret memindahkan ---------- */
  const w = withBoard();
  w.eval(`(()=>{
    const c=new Chess();c.load_pgn('1. e4 e5');
    const mvs=c.history({verbose:true});
    const awal=new Chess();
    positions=[{fen:awal.fen(),turn:'w',num:1,mat:0,draw:false,mate:false,cp:0,best:'e2e4',pv:[]}];
    moves=[];
    const walk=new Chess();
    for(const m of mvs){walk.move(m.san);moves.push(m);positions.push({fen:walk.fen(),turn:walk.turn(),num:+walk.fen().split(' ')[5],mat:0,draw:false,mate:false,cp:0,best:null,pv:[]})}
    current=2;players={w:'Alpha',b:'Beta'};resultTag='1-0';
    document.getElementById('result').hidden=false;
    drawBoard();
  })()`);

  const board = w.document.getElementById('board');
  ok(board && board.querySelectorAll('[data-square]').length === 64, 'papan analisis tergambar 64 petak');

  /* ketukan biasa: memilih bidak, belum melangkah */
  const d2 = () => board.querySelector('[data-square="d2"]');
  ev(w, d2(), 'pointerdown', TENGAH('d2'));
  ok(w.document.querySelector('.dragPiece') === null, 'bayangan belum dibuat sebelum jari bergeser');
  ev(w, board, 'pointerup', TENGAH('d2'));
  ev(w, d2(), 'click', TENGAH('d2'));
  ok(w.eval('sel') === 'd2', 'ketukan memilih bidak (perilaku lama tetap)', w.eval('sel'));
  ok(!!board.querySelector('.sq.selected'), 'petak terpilih ditandai di papan');
  ok(w.eval('legalFrom.length') > 0, 'langkah legal ditampilkan setelah memilih', w.eval('legalFrom.length'));
  ok(w.eval('moves.length') === 2, 'ketukan tidak menjalankan langkah', w.eval('moves.length'));

  /* seret d2 -> d4 */
  ev(w, board.querySelector('[data-square="d2"]'), 'pointerdown', TENGAH('d2'));
  ev(w, board, 'pointermove', { x: 352, y: 600 });
  ok(!!w.document.querySelector('.dragPiece'), 'bidak terangkat: bayangan mengikuti jari');
  ok(!!board.querySelector('.sq.dragOver'), 'petak yang dilewati diberi cincin');
  ev(w, board, 'pointermove', TENGAH('d4'));
  ok(board.querySelector('.sq.dragOver').dataset.square === 'd4', 'cincin pindah ke petak di bawah jari', board.querySelector('.sq.dragOver').dataset.square);
  /* papan digambar ulang oleh pilih(); lepas di luar papan tetap memakai
     koordinat, jadi langkahnya tidak hilang. */
  ev(w, w.document.body, 'pointerup', TENGAH('d4'));
  ok(w.document.querySelector('.dragPiece') === null, 'bayangan dibersihkan setelah dilepas');
  ok(board.querySelector('.sq.dragOver') === null, 'cincin dilepas ikut dibersihkan');
  ok(w.eval('br!==null'), 'seret-lepas menjalankan langkah (cabang percobaan dibuat)', w.eval('br'));
  ok(/Cabang/.test(w.document.getElementById('branchBar').textContent), 'bilah cabang mengonfirmasi langkahnya', w.document.getElementById('branchBar').textContent.slice(0, 60));
  ok(/3PP3/.test(w.eval('positions[current].fen')), 'posisi baru benar-benar dipakai (d2-d4)', w.eval('positions[current].fen'));
  ok(w.__animasi.length >= 1, 'bidak dianimasikan saat mendarat', w.__animasi.length);
  ok(w.__animasi.every((a) => a.o.duration === 200 || a.o.duration === 240), 'durasi animasi papan konsisten', w.__animasi.map((a) => a.o.duration));

  /* klik susulan tepat setelah seret tidak boleh dihitung dua kali */
  const cabangSebelum = w.eval('moves.length');
  ok(w.eval('sel') === null, 'setelah seret tidak ada bidak yang masih terpilih');
  ev(w, board.querySelector('[data-square="d4"]'), 'click', TENGAH('d4'));
  ok(w.eval('moves.length') === cabangSebelum, 'klik susulan setelah seret tidak menambah langkah', [cabangSebelum, w.eval('moves.length')]);
  ok(w.eval('sel') === null, 'klik susulan setelah seret diabaikan sepenuhnya', w.eval('sel'));

  /* giliran hitam: bidak putih tidak boleh diangkat sama sekali */
  await sleep(400);
  const sebelum = w.eval('moves.length');
  ev(w, board.querySelector('[data-square="a2"]'), 'pointerdown', TENGAH('a2'));
  ev(w, board, 'pointermove', TENGAH('a4'));
  ok(w.document.querySelector('.dragPiece') === null, 'bidak di luar giliran tidak bisa diangkat');
  ev(w, board, 'pointerup', TENGAH('a4'));
  ok(w.eval('moves.length') === sebelum, 'menyeret bidak di luar giliran tidak melangkah', [sebelum, w.eval('moves.length')]);

  /* ketuk-petak (perilaku lama) tetap bisa menangkap: e5xd4 */
  const e5 = () => board.querySelector('[data-square="e5"]');
  ev(w, e5(), 'pointerdown', TENGAH('e5'));
  ev(w, board, 'pointerup', TENGAH('e5'));
  ev(w, e5(), 'click', TENGAH('e5'));
  ok(w.eval('sel') === 'e5', 'ketuk memilih bidak hitam', w.eval('sel'));
  ev(w, board.querySelector('[data-square="d4"]'), 'click', TENGAH('d4'));
  ok(w.eval('moves.length') === sebelum + 1, 'ketuk petak tujuan menjalankan penangkapan', [sebelum, w.eval('moves.length')]);
  ok(w.eval('moves[moves.length-1].san') === 'exd4', 'penangkapan tercatat benar', w.eval('moves[moves.length-1].san'));

  /* papan latihan kini memakai seretPapan yang sama, bukan penangan sendiri */
  ok(w.eval("typeof seretLatihan.batal") === 'function', 'papan latihan memakai seretPapan bersama');
  ok(w.eval("!document.getElementById('practiceBoard').onpointerdown"), 'penangan pointer lama papan latihan sudah dibuang');
  ok(w.eval("typeof papanFx") !== 'undefined', 'status animasi papan tersedia untuk modul cabang');

  /* ---------- 3. papan puzzle: seret-lepas menyelesaikan puzzle ---------- */
  const CSV = 'PuzzleId,FEN,Moves,Rating,Themes\n'
    + 'tst001,7k/p4ppp/8/8/8/8/5PPP/1R4K1 b - - 0 1,a7a6 b1b8,800,mateIn1 short\n';
  const pz = withBoard({
    beforeParse(win) {
      win.fetch = (url) => String(url).includes('puzzles.csv')
        ? Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(CSV), json: () => Promise.resolve({}) })
        : Promise.reject(new Error('offline'));
    }
  });
  pz.Worker = H.fakeWorker(new Map());
  await sleep(40);
  const pzBoard = pz.document.getElementById('pzBoard');
  pz.document.getElementById('pzTheme').value = 'mateIn1';
  pz.document.getElementById('pzStart').click();
  await sleep(60);
  ok(/tst001/.test(pz.document.getElementById('pzTitle').textContent), 'puzzle uji termuat', pz.document.getElementById('pzTitle').textContent);
  ok(pzBoard.querySelectorAll('[data-square]').length === 64, 'papan puzzle tergambar 64 petak');

  pz.document.querySelector('#pzBoard [data-square="b1"]').dispatchEvent(new pz.MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 150, clientY: 750 }));
  pzBoard.dispatchEvent(new pz.MouseEvent('pointermove', { bubbles: true, cancelable: true, clientX: 150, clientY: 740 }));
  ok(!!pz.document.querySelector('.dragPiece'), 'bidak puzzle terangkat saat diseret');
  ok(pzBoard.querySelector('.sq.selected'), 'petak asal menyala selama diseret');
  pzBoard.dispatchEvent(new pz.MouseEvent('pointermove', { bubbles: true, cancelable: true, clientX: 150, clientY: 50 }));
  ok(pzBoard.querySelector('.sq.dragOver').dataset.square === 'b8', 'cincin tujuan mengikuti jari di papan puzzle', pzBoard.querySelector('.sq.dragOver').dataset.square);
  /* papan sudah digambar ulang oleh pilih() di atas; lepas tetap dihitung
     karena seret mengikuti koordinat, bukan elemen yang dipegang. */
  pz.dispatchEvent(new pz.MouseEvent('pointerup', { bubbles: true, cancelable: true, clientX: 150, clientY: 50 }));
  await sleep(60);
  ok(pz.document.querySelector('.dragPiece') === null, 'bayangan dibersihkan di papan puzzle');
  ok(!pz.document.getElementById('pzDone').hidden, 'seret-lepas Rb8# menyelesaikan puzzle');
  ok(/Sempurna/.test(pz.document.getElementById('pzDoneTitle').textContent), 'penyelesaian lewat seret dinilai sempurna', pz.document.getElementById('pzDoneTitle').textContent);
  ok(pz.__animasi.length >= 1, 'langkah puzzle dianimasikan', pz.__animasi.length);
  const gerak = pz.__animasi[0];
  /* elemen sudah berada di petak tujuan, jadi animasi mulai dari selisih
     (asal - tujuan) = +700 px ke bawah, lalu meluncur ke 0. */
  ok(gerak && /translate\(0px,700px\)/.test(gerak.kf[0].transform), 'bidak puzzle meluncur dari b1 ke b8', gerak && gerak.kf[0].transform);

  done('all board animation & drag checks passed');
})();
