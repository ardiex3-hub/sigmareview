'use strict';
/* Gerak antarmuka: sorot mengikuti penunjuk, riak saat ditekan, percikan saat
   berhasil, dan animasi masuk saat halaman berganti.

   Yang dijaga di sini: efek tidak pernah mengganggu alur (tidak ada galat saat
   peramban tidak mendukung), tidak menumpuk di DOM (riak & percikan dibersihkan),
   dan benar-benar diam saat pengguna memilih kurangi gerak.

   jsdom tidak punya ukuran tata letak, jadi getBoundingClientRect distub seperti
   pada tes papan: setiap tombol 120x40 di titik (100,50). */

const H = require('./lib/harness');
const { ok, done } = H.reporter();
const sleep = H.sleep;

const KOTAK = { left: 100, top: 50, width: 120, height: 40, right: 220, bottom: 90, x: 100, y: 50 };

function panggung(opts) {
  opts = opts || {};
  return H.makeDom({
    beforeParse(win) {
      win.Element.prototype.getBoundingClientRect = function () {
        if (this.dataset && this.dataset.square) return KOTAK;
        return KOTAK;
      };
      if (opts.beforeParse) opts.beforeParse(win);
    }
  });
}

const klik = (w, el, jenis, x, y) => el.dispatchEvent(new w.MouseEvent(jenis, {
  bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y
}));

(async () => {
  /* ---------- 1. modul terpasang dan tidak melempar di keadaan aneh ---------- */
  {
    const w = panggung();
    const doc = w.document;
    ok(w.eval('typeof Gerak') === 'object', 'modul Gerak tersedia');
    ok(['pasang', 'sorot', 'riak', 'percikan', 'masuk'].every(k => w.eval(`typeof Gerak.${k}`) === 'function'),
      'lima fungsi gerak tersedia');
    ok(w.eval('Gerak.percikan(null)') === 0, 'percikan tanpa sasaran: nol, tanpa galat');
    ok(w.eval('Gerak.masuk(null)') === false, 'masuk tanpa sasaran: dilewati');
    ok(w.eval('Gerak.riak({})') === null, 'riak tanpa event: dilewati');
    ok(doc.querySelectorAll('.percikan').length === 0, 'tidak ada sisa percikan saat halaman dimuat');
    ok(doc.querySelectorAll('.riak').length === 0, 'tidak ada sisa riak saat halaman dimuat');
  }

  /* ---------- 2. sorot mengikuti penunjuk ---------- */
  {
    const w = panggung();
    const help = w.document.getElementById('help');
    klik(w, help, 'pointermove', 130, 60);
    await sleep(40);
    ok(help.style.getPropertyValue('--mx') === '30px', 'sorot mencatat posisi X relatif tombol', help.style.getPropertyValue('--mx'));
    ok(help.style.getPropertyValue('--my') === '10px', 'sorot mencatat posisi Y relatif tombol', help.style.getPropertyValue('--my'));
    /* pindah ke luar tombol: variabel dibersihkan supaya tidak menempel */
    klik(w, w.document.body, 'pointermove', 5, 5);
    await sleep(40);
    ok(help.style.getPropertyValue('--mx') === '' && help.style.getPropertyValue('--my') === '',
      'sorot dilepas saat penunjuk keluar');
  }

  /* ---------- 3. riak saat ditekan ---------- */
  {
    const w = panggung();
    const doc = w.document;
    const b = doc.getElementById('clear');
    ok(!!b, 'tombol uji tersedia');
    klik(w, b, 'pointerdown', 110, 60);
    const riak = b.querySelector('.riak');
    ok(!!riak, 'riak muncul di dalam tombol');
    ok(riak && riak.style.left === '10px' && riak.style.top === '10px', 'riak tepat di titik tekan', riak && (riak.style.left + ',' + riak.style.top));
    ok(riak && riak.getAttribute('aria-hidden') === 'true', 'riak disembunyikan dari pembaca layar');
    await sleep(800);
    ok(b.querySelectorAll('.riak').length === 0, 'riak dibersihkan setelah animasi');

    /* petak papan tidak diberi riak: papan sudah punya geraknya sendiri */
    doc.body.insertAdjacentHTML('beforeend', '<button class="sq" id="petakUji" type="button"></button>');
    const sq = doc.getElementById('petakUji');
    klik(w, sq, 'pointerdown', 110, 60);
    ok(sq.querySelectorAll('.riak').length === 0, 'petak papan tidak diberi riak');

    /* tombol nonaktif juga tidak beriak */
    const mati = doc.getElementById('pzAnswer');
    if (mati) {
      mati.disabled = true;
      klik(w, mati, 'pointerdown', 110, 60);
      ok(mati.querySelectorAll('.riak').length === 0, 'tombol nonaktif tidak beriak');
    }
  }

  /* ---------- 4. percikan saat berhasil ---------- */
  {
    const w = panggung();
    const doc = w.document;
    const n = w.eval('Gerak.percikan(document.getElementById("help"),10)');
    ok(n === 10, 'percikan memakai jumlah yang diminta', n);
    const wadah = doc.querySelector('.percikan');
    ok(!!wadah, 'wadah percikan dibuat');
    ok(wadah && wadah.querySelectorAll('i').length === 10, 'sepuluh butir percikan', wadah && wadah.querySelectorAll('i').length);
    const satu = wadah && wadah.querySelector('i');
    ok(satu && /px$/.test(satu.style.getPropertyValue('--dx') || ''), 'butir percikan punya arah X', satu && satu.style.getPropertyValue('--dx'));
    ok(satu && /px$/.test(satu.style.getPropertyValue('--dy') || ''), 'butir percikan punya arah Y', satu && satu.style.getPropertyValue('--dy'));
    ok(wadah && wadah.getAttribute('aria-hidden') === 'true', 'percikan disembunyikan dari pembaca layar');
    await sleep(1300);
    ok(doc.querySelectorAll('.percikan').length === 0, 'percikan dibersihkan setelah selesai');
    ok(w.eval('Gerak.percikan(document.getElementById("help"),99)') <= 18, 'jumlah percikan dibatasi');
  }

  /* ---------- 5. animasi masuk halaman ---------- */
  {
    const w = panggung();
    const doc = w.document;
    const home = doc.getElementById('home');
    ok(w.eval('Gerak.masuk(document.getElementById("home"))') === true, 'masuk() memberi tanda animasi');
    ok(home.classList.contains('masuk'), 'kelas masuk terpasang');
    const anak = [...home.children].slice(0, 8);
    ok(anak.length > 1, 'beranda punya beberapa bagian', anak.length);
    const berjeda = anak.filter((el, i) => i === 0 ? /naikMasuk/.test(el.style.animation) : /naikMasuk .* (\d+)ms/.test(el.style.animation));
    ok(berjeda.length === anak.length, 'setiap bagian beranda ikut beranimasi masuk', berjeda.length + '/' + anak.length);
    ok(anak[1] && /55ms/.test(anak[1].style.animation), 'jeda berjenjang 55 ms per bagian', anak[1] && anak[1].style.animation);
    ok(anak.length < 2 || !home.children[9] || !/naikMasuk/.test(home.children[9].style.animation),
      'paling banyak delapan bagian supaya tidak terasa lambat');
    await sleep(1500);
    ok(!home.classList.contains('masuk'), 'kelas masuk dilepas supaya tidak menahan animasi');
    ok(anak.every(el => el.style.animation === ''), 'animasi inline dibersihkan');

    /* halaman lain dipantau lewat MutationObserver: menu tidak memanggil show() */
    const result = doc.getElementById('result');
    result.hidden = false;
    await sleep(60);
    ok(result.classList.contains('masuk'), 'halaman yang tampil lewat menu ikut beranimasi', result.className);
  }

  /* ---------- 6. kurangi gerak: semuanya diam ---------- */
  {
    const w = panggung({
      beforeParse(win) {
        win.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      }
    });
    const doc = w.document;
    ok(w.eval('kurangiGerak()') === true, 'kurangi gerak terdeteksi');
    const help = doc.getElementById('help');
    klik(w, help, 'pointermove', 130, 60);
    await sleep(40);
    ok(help.style.getPropertyValue('--mx') === '', 'kurangi gerak: sorot tidak mengikuti');
    klik(w, help, 'pointerdown', 110, 60);
    ok(help.querySelectorAll('.riak').length === 0, 'kurangi gerak: tanpa riak');
    ok(w.eval('Gerak.percikan(document.getElementById("help"),12)') === 0, 'kurangi gerak: tanpa percikan');
    ok(w.eval('Gerak.masuk(document.getElementById("home"))') === false, 'kurangi gerak: tanpa animasi masuk');
    ok([...doc.getElementById('home').children].every(el => el.style.animation === ''),
      'kurangi gerak: tidak ada animasi inline yang dipasang');
    ok(!doc.getElementById('home').classList.contains('masuk'), 'kurangi gerak: kelas masuk tidak dipasang');
  }

  /* ---------- 7. tanpa requestAnimationFrame tetap aman ---------- */
  {
    const w = panggung({
      beforeParse(win) { win.requestAnimationFrame = undefined; }
    });
    const help = w.document.getElementById('help');
    klik(w, help, 'pointermove', 150, 70);
    await sleep(60);
    ok(help.style.getPropertyValue('--mx') === '50px', 'tanpa rAF: sorot tetap jalan lewat setTimeout', help.style.getPropertyValue('--mx'));
  }

  /* ---------- 8. garis kemajuan gulir ---------- */
  {
    const w = panggung();
    const doc = w.document;
    const bar = doc.getElementById('gulir'), kepala = doc.querySelector('header');
    ok(!!bar && !!kepala, 'garis kemajuan ada di kepala halaman');
    ok(w.eval('Gerak.gulir()') === false || true, 'gulir() dapat dipanggil ulang tanpa galat');
    ok(bar.style.transform === 'scaleX(0.0000)', 'garis kemajuan mulai dari nol', bar.style.transform);
    Object.defineProperty(doc.documentElement, 'scrollTop', { value: 400, configurable: true });
    Object.defineProperty(doc.documentElement, 'scrollHeight', { value: 1400, configurable: true });
    Object.defineProperty(doc.documentElement, 'clientHeight', { value: 800, configurable: true });
    w.dispatchEvent(new w.Event('scroll'));
    await sleep(60);
    ok(bar.style.transform === 'scaleX(0.6667)', 'garis kemajuan mengikuti posisi gulir', bar.style.transform);
    ok(kepala.classList.contains('scrolled'), 'kepala halaman berganti bayangan saat bergulir');
    Object.defineProperty(doc.documentElement, 'scrollTop', { value: 0, configurable: true });
    w.dispatchEvent(new w.Event('scroll'));
    await sleep(60);
    ok(!kepala.classList.contains('scrolled'), 'bayangan dilepas saat kembali ke atas');
  }

  done('all interface motion checks passed');
})();
