'use strict';
/* Gerak papan & bidak (src/17-papan.js): cahaya yang mengikuti penunjuk, bidak
   masuk berurutan, kilat petak, serpihan tangkapan, goyang raja, promosi, dan
   guncangan skakmat.

   Yang dijaga: efek benar-benar dipasang di petak yang tepat, selalu
   dibersihkan (tidak menumpuk di DOM), tidak dipentaskan dua kali untuk
   langkah yang sama, dan diam total saat pengguna meminta kurangi gerak. */

const fs = require('fs');
const path = require('path');
const H = require('./lib/harness');
const { ok, done } = H.reporter();
const sleep = H.sleep;

const ROOT = path.resolve(__dirname, '..');
const PETAK = 50;

function kotakPetak(key) {
  const file = 'abcdefgh'.indexOf(key[0]), rank = +key[1];
  return { left: file * PETAK, top: (8 - rank) * PETAK, width: PETAK, height: PETAK,
    right: file * PETAK + PETAK, bottom: (8 - rank) * PETAK + PETAK, x: file * PETAK, y: (8 - rank) * PETAK };
}

/* Papan 64 petak dengan bidak-bidak dari FEN tertentu. */
function papan(w, fen) {
  const c = new w.Chess(fen);
  let html = '';
  for (let j = 0; j < 64; j++) {
    const key = 'abcdefgh'[j % 8] + (8 - Math.floor(j / 8));
    const piece = c.get(key);
    html += `<div class="sq" data-square="${key}">${piece ? `<img alt="" src="x.svg">` : ''}</div>`;
  }
  const el = w.document.createElement('div');
  el.className = 'board';
  el.id = 'uji';
  el.innerHTML = html;
  w.document.body.append(el);
  return el;
}

function panggung(opts) {
  opts = opts || {};
  return H.makeDom({
    beforeParse(win) {
      win.Element.prototype.getBoundingClientRect = function () {
        const k = this.dataset && this.dataset.square;
        if (k) return kotakPetak(k);
        if (this.classList && this.classList.contains('board')) {
          return { left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0 };
        }
        return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 };
      };
      if (opts.reduced) win.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      if (opts.beforeParse) opts.beforeParse(win);
    }
  });
}

const AWAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const SKAKMAT = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';

(async () => {
  /* ---------- 1. modul & pemasangan ---------- */
  {
    const w = panggung();
    ok(w.eval('typeof PapanGerak') === 'object', 'modul PapanGerak tersedia');
    ok(['pasang', 'pendar', 'masuk', 'kilat', 'serpih', 'skak', 'promosi', 'mat', 'rajaDi', 'sesudah']
      .every(k => w.eval(`typeof PapanGerak.${k}`) === 'function'), 'sepuluh fungsi papan tersedia');
    ok(w.eval('PapanGerak.sesudah(null,null)') === null, 'sesudah tanpa sasaran: dilewati');
    ok(w.eval('PapanGerak.kilat(null,"e4")') === 0, 'kilat tanpa papan: nol');
    ok(w.eval('PapanGerak.serpih(null,"e4")') === 0, 'serpih tanpa papan: nol');
    ok(w.eval('PapanGerak.mat(null)') === false, 'guncangan tanpa sasaran: dilewati');
    ok(w.eval('PapanGerak.skak(null,"e1")') === null, 'goyang tanpa papan: dilewati');
    /* papan memanggil modul ini setelah setiap gambar */
    const sumber = fs.readFileSync(path.join(ROOT, 'src', '03-board.js'), 'utf8');
    ok(/PapanGerak\.sesudah\(\$\('board'\)/.test(sumber), 'drawBoard memanggil PapanGerak.sesudah');
    ok(/papanIsiSebelum|isiSebelum/.test(sumber), 'drawBoard menghitung isi papan sebelum digambar');
  }

  /* ---------- 2. cahaya mengikuti penunjuk ---------- */
  {
    const w = panggung();
    const el = papan(w, AWAL);
    el.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 300 }));
    await sleep(50);
    ok(el.style.getPropertyValue('--bx') === '25.0%', 'sorot papan mencatat posisi X dalam persen', el.style.getPropertyValue('--bx'));
    ok(el.style.getPropertyValue('--by') === '75.0%', 'sorot papan mencatat posisi Y dalam persen', el.style.getPropertyValue('--by'));
    /* pindah ke luar papan: variabel dibersihkan */
    w.document.body.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 5, clientY: 5 }));
    await sleep(50);
    ok(el.style.getPropertyValue('--bx') === '' && el.style.getPropertyValue('--by') === '', 'sorot dilepas saat keluar papan');
  }

  /* ---------- 3. bidak masuk berurutan ---------- */
  {
    const w = panggung();
    const el = papan(w, AWAL);
    const kosong = w.document.createElement('div');
    kosong.className = 'board';
    w.document.body.append(kosong);
    ok(w.eval('PapanGerak.masuk(document.createElement("div"))') === false, 'papan kosong tidak dianimasikan');
    ok(w.eval('PapanGerak.masuk(document.getElementById("uji"))') === true, 'papan berisi dapat dianimasikan');
    ok(el.classList.contains('papanMasuk'), 'kelas papanMasuk terpasang');
    await sleep(1200);
    ok(!el.classList.contains('papanMasuk'), 'kelas papanMasuk dilepas setelah sapuan selesai');
  }

  /* ---------- 4. kilat petak asal & tujuan ---------- */
  {
    const w = panggung();
    const el = papan(w, AWAL);
    const n = w.eval('PapanGerak.kilat(document.getElementById("uji"),"e2","e4")');
    ok(n === 2, 'kilat dipasang di dua petak', n);
    const e2 = el.querySelector('[data-square="e2"]'), e4 = el.querySelector('[data-square="e4"]');
    ok(e2.classList.contains('kilat') && e4.classList.contains('kilat'), 'petak asal dan tujuan berkilat');
    await sleep(1000);
    ok(!e2.classList.contains('kilat') && !e4.classList.contains('kilat'), 'kilat dibersihkan');
    ok(w.eval('PapanGerak.kilat(document.getElementById("uji"),"zz","e4")') === 1, 'petak tak dikenal dilewati');
  }

  /* ---------- 5. serpihan saat menangkap ---------- */
  {
    const w = panggung();
    const el = papan(w, AWAL);
    const n = w.eval('PapanGerak.serpih(document.getElementById("uji"),"e5")');
    ok(n === 8, 'delapan serpihan', n);
    const wadah = el.querySelector('[data-square="e5"] .serpih');
    ok(!!wadah, 'serpihan menempel di petak tujuan');
    ok(wadah && wadah.querySelectorAll('i').length === 8, 'delapan butir serpihan', wadah && wadah.querySelectorAll('i').length);
    const satu = wadah && wadah.querySelector('i');
    ok(satu && /%$/.test(satu.style.getPropertyValue('--dx')), 'serpihan punya arah X', satu && satu.style.getPropertyValue('--dx'));
    ok(wadah && wadah.getAttribute('aria-hidden') === 'true', 'serpihan disembunyikan dari pembaca layar');
    await sleep(900);
    ok(el.querySelectorAll('.serpih').length === 0, 'serpihan dibersihkan');
  }

  /* ---------- 6. raja bergoyang & letak raja ---------- */
  {
    const w = panggung();
    const el = papan(w, SKAKMAT);
    const raja = w.eval('PapanGerak.rajaDi(new Chess("' + SKAKMAT + '"))');
    ok(raja === 'e1', 'letak raja yang berjalan ditemukan', raja);
    const sq = w.eval('PapanGerak.skak(document.getElementById("uji"),"e1") && "e1"');
    ok(sq === 'e1', 'goyang dipasang di petak raja');
    ok(el.querySelector('[data-square="e1"]').classList.contains('goyang'), 'petak raja bergoyang');
    await sleep(800);
    ok(!el.querySelector('[data-square="e1"]').classList.contains('goyang'), 'goyang dibersihkan');
  }

  /* ---------- 7. promosi & guncangan skakmat ---------- */
  {
    const w = panggung();
    const el = papan(w, AWAL);
    ok(w.eval('PapanGerak.promosi(document.getElementById("uji"),"e8") && true') === true, 'promosi menerima petak');
    ok(el.querySelector('[data-square="e8"]').classList.contains('promosi'), 'cincin promosi terpasang');
    await sleep(900);
    ok(!el.querySelector('[data-square="e8"]').classList.contains('promosi'), 'cincin promosi dibersihkan');
    ok(w.eval('PapanGerak.mat(document.getElementById("uji"))') === true, 'guncangan skakmat dipasang');
    ok(el.classList.contains('mat'), 'papan berguncang');
    await sleep(1000);
    ok(!el.classList.contains('mat'), 'guncangan berhenti');
  }

  /* ---------- 8. sesudah(): satu tempat untuk semua reaksi ---------- */
  {
    const w = panggung();
    const el = papan(w, AWAL);
    const hasil = w.eval(`(()=>{
      const c=new Chess('${AWAL}');
      return PapanGerak.sesudah(document.getElementById('uji'),{
        isi:0,
        langkah:{from:'e2',to:'e4',flags:'b',piece:'p'},
        catur:c
      });
    })()`);
    ok(hasil && hasil.masuk === true, 'papan kosong -> animasi masuk', hasil && hasil.masuk);
    ok(hasil && hasil.baru === true, 'langkah baru dikenali', hasil && hasil.baru);
    ok(hasil && hasil.kilat === 2 && hasil.serpih === 0, 'langkah biasa: kilat dua petak, tanpa serpihan', hasil && (hasil.kilat + ',' + hasil.serpih));
    ok(el.querySelectorAll('.kilat').length === 2, 'dua petak berkilat di DOM');

    /* langkah yang sama digambar ulang (mis. pengguna memilih bidak) tidak
       dipentaskan ulang */
    const ulang = w.eval(`(()=>{
      const c=new Chess('${AWAL}');
      return PapanGerak.sesudah(document.getElementById('uji'),{
        isi:64,langkah:{from:'e2',to:'e4',flags:'b',piece:'p'},catur:c
      });
    })()`);
    ok(ulang && ulang.baru === false && ulang.kilat === 0, 'langkah yang sama tidak diulang', ulang && (ulang.baru + ',' + ulang.kilat));

    /* tangkapan menghasilkan serpihan, promosi menghasilkan cincin */
    const tangkap = w.eval(`(()=>{
      const c=new Chess('${AWAL}');
      return PapanGerak.sesudah(document.getElementById('uji'),{
        isi:64,langkah:{from:'d4',to:'e5',flags:'c',piece:'p',promotion:'q'},catur:c
      });
    })()`);
    ok(tangkap && tangkap.serpih === 8, 'tangkapan memunculkan serpihan', tangkap && tangkap.serpih);
    ok(tangkap && tangkap.promosi === true, 'promosi memunculkan cincin');

    /* skakmat: raja bergoyang dan papan berguncang */
    const mat = w.eval(`(()=>{
      const c=new Chess('${SKAKMAT}');
      return PapanGerak.sesudah(document.getElementById('uji'),{
        isi:64,langkah:{from:'d8',to:'h4',flags:'b',piece:'q'},catur:c
      });
    })()`);
    ok(mat && mat.skak === true, 'raja bergoyang saat skak', mat && mat.skak);
    ok(mat && mat.mat === true, 'papan berguncang saat skakmat', mat && mat.mat);
  }

  /* ---------- 9. kurangi gerak: papan diam ---------- */
  {
    const w = panggung({ reduced: true });
    const el = papan(w, AWAL);
    el.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 100 }));
    await sleep(50);
    ok(el.style.getPropertyValue('--bx') === '', 'kurangi gerak: tanpa sorot papan');
    ok(w.eval('PapanGerak.masuk(document.getElementById("uji"))') === false, 'kurangi gerak: tanpa bidak masuk');
    ok(w.eval('PapanGerak.kilat(document.getElementById("uji"),"e2","e4")') === 0, 'kurangi gerak: tanpa kilat');
    ok(w.eval('PapanGerak.serpih(document.getElementById("uji"),"e5")') === 0, 'kurangi gerak: tanpa serpihan');
    ok(w.eval('PapanGerak.skak(document.getElementById("uji"),"e1")') === null, 'kurangi gerak: raja tidak bergoyang');
    ok(w.eval('PapanGerak.mat(document.getElementById("uji"))') === false, 'kurangi gerak: papan tidak berguncang');
    ok(el.querySelectorAll('.kilat,.serpih,.goyang,.promosi').length === 0, 'kurangi gerak: tidak ada kelas gerak di papan');
  }

  /* ---------- 10. tanpa requestAnimationFrame tetap aman ---------- */
  {
    const w = panggung({ beforeParse(win) { win.requestAnimationFrame = undefined; } });
    const el = papan(w, AWAL);
    el.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 200, clientY: 200 }));
    await sleep(60);
    ok(el.style.getPropertyValue('--bx') === '50.0%', 'tanpa rAF: sorot papan tetap jalan', el.style.getPropertyValue('--bx'));
  }

  done('all board & piece motion checks passed');
})();
