'use strict';
/* Ketahanan pemuatan mesin Stockfish di Web Worker.

   Yang diuji bukan mesin aslinya (itu tugas CI browser), melainkan perilaku saat
   mesin TIDAK bersuara: gangguan jaringan, berkas hilang, atau WASM terhenti.
   Dulu semuanya berakhir dengan satu pesan "tidak menerima uciok dalam 25 detik"
   tanpa jalan keluar. Sekarang: satu kali coba ulang otomatis, pesan yang
   menyebut sebabnya (termasuk kode HTTP dari pemeriksaan berkas), dan tombol
   "Coba lagi" di panel galat.

   Batas waktu dipendekkan lewat window.ENGINE_LIMITS supaya tes tetap cepat. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();
const sleep = H.sleep;

const LIMITS = { retry: 20, idle: 70, total: 600, search: 600 };
const PGN = '[Event "Tes"]\n[White "Alpha"]\n[Black "Beta"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 1-0';
const okProbe = () => Promise.resolve({ ok: true, status: 200 });

function mount(opts) {
  const w = H.makeDom({
    Worker: opts.Worker,
    fetch: opts.fetch || okProbe,
    beforeParse(win) { if (opts.limits !== null) win.ENGINE_LIMITS = Object.assign({}, opts.limits || LIMITS); }
  });
  return w;
}

function run(w) {
  w.document.getElementById('pgn').value = PGN;
  w.document.getElementById('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
}

const txt = (w, sel) => (w.document.querySelector(sel) || {}).textContent || '';
const $ = (w, sel) => w.document.querySelector(sel);

/* Worker yang tidak pernah menjawab apa pun. */
function silentWorker() {
  let made = 0;
  class Silent {
    constructor() { this.onmessage = null; this.onerror = null; made++; }
    postMessage() {}
    terminate() {}
  }
  Silent.instances = () => made;
  return Silent;
}

/* Worker yang menyapa lalu diam: seperti WASM yang berhenti di tengah jalan. */
function bannerThenSilentWorker() {
  let made = 0;
  class Banner {
    constructor() {
      this.onmessage = null; this.onerror = null; made++;
      setTimeout(() => this.onmessage && this.onmessage({ data: 'Stockfish 19 by the Stockfish developers (see AUTHORS file)' }), 1);
    }
    postMessage() {}
    terminate() {}
  }
  Banner.instances = () => made;
  return Banner;
}

/* Worker yang diam di percobaan pertama, lalu normal setelah dicoba ulang. */
function flakyWorker(Inner) {
  let made = 0;
  class Flaky extends Inner {
    constructor() { super(); this.silent = ++made === 1; }
    emit(s) { if (!this.silent) super.emit(s); }
    postMessage(m) { if (!this.silent) super.postMessage(m); }
    terminate() { this.silent = false; try { super.terminate(); } catch (e) {} }
  }
  return Flaky;
}

(async () => {
  /* ---------- 1. tidak ada pesan sama sekali: coba ulang sekali, lalu jelaskan ---------- */
  {
    const W = silentWorker();
    const w = mount({ Worker: W });
    run(w);
    ok($(w, '#progress').hidden === false, 'layar progres muncul saat menunggu mesin');
    await sleep(60);
    ok(W.instances() === 2, 'worker dicoba ulang sekali secara otomatis', W.instances());
    await sleep(400);
    const msg = txt(w, '#error');
    ok(/tidak mengirim satu pun pesan/.test(msg), 'pesan galat menyebut mesin bisu', msg);
    ok(/stockfish-19-lite-single\.wasm/.test(msg), 'pesan galat menunjuk berkas wasm yang dicurigai', msg);
    ok(/HTTP\(S\)/.test(msg), 'pesan galat mengingatkan syarat HTTP(S)', msg);
    ok($(w, '#home').hidden === false, 'pengguna dikembalikan ke beranda', txt(w, '#error'));
    const retry = $(w, '#retryEngine');
    ok(retry && retry.textContent === 'Coba lagi', 'ada tombol "Coba lagi" di panel galat', retry && retry.textContent);
    retry.click();
    await sleep(30);
    ok(W.instances() === 3, 'menekan "Coba lagi" benar-benar memuat mesin lagi', W.instances());
    ok(txt(w, '#error') === '', 'pesan galat dibersihkan saat mencoba lagi', txt(w, '#error'));
    await sleep(400);
    ok($(w, '#retryEngine') !== null, 'kegagalan kedua tetap menyediakan tombol coba lagi');
  }

  /* ---------- 2. mesin menyapa lalu diam: sebut pesan terakhirnya ---------- */
  {
    const W = bannerThenSilentWorker();
    const w = mount({ Worker: W });
    run(w);
    await sleep(300);
    const msg = txt(w, '#error');
    ok(W.instances() === 1, 'tidak dicoba ulang bila mesin sempat bersuara', W.instances());
    ok(/tidak ada kabar selama/.test(msg), 'pesan galat menyebut jeda tanpa kabar', msg);
    ok(/Stockfish 19/.test(msg), 'pesan terakhir mesin ikut ditampilkan untuk diagnosis', msg);
    ok($(w, '#retryEngine') !== null, 'tombol coba lagi tetap ada');
  }

  /* ---------- 3. gangguan sesaat: percobaan kedua berhasil ---------- */
  {
    const FakeWorker = flakyWorker(H.fakeWorker(new Map()));
    const w = mount({ Worker: FakeWorker });
    run(w);
    let doneReview = false;
    for (let i = 0; i < 60 && !doneReview; i++) {
      await sleep(20);
      doneReview = $(w, '#result').hidden === false;
    }
    ok(doneReview, 'review tetap selesai setelah satu percobaan gagal');
    ok(txt(w, '#error') === '', 'tidak ada pesan galat bila percobaan kedua berhasil', txt(w, '#error'));
    ok(/Akurasi/.test(txt(w, '#result h2') + txt(w, '#result')), 'hasil analisis benar-benar terisi');
  }

  /* ---------- 4. berkas wasm hilang: sebabnya disebut, bukan ditebak ---------- */
  {
    const W = silentWorker();
    const w = mount({
      Worker: W,
      fetch: () => Promise.resolve({ ok: false, status: 404 })
    });
    run(w);
    await sleep(500);
    const msg = txt(w, '#error');
    ok(/HTTP 404/.test(msg), 'kode HTTP dari pemeriksaan berkas disebut di pesan galat', msg);
  }

  /* ---------- 5. fetch tidak tersedia: tetap jalan, tanpa tambahan sebab ---------- */
  {
    const FakeWorker = H.fakeWorker(new Map());
    const w = H.makeDom({
      Worker: FakeWorker,
      fetch: null,
      beforeParse(win) {
        win.ENGINE_LIMITS = Object.assign({}, LIMITS);
        win.fetch = undefined;
      }
    });
    run(w);
    let ok5 = false;
    for (let i = 0; i < 40 && !ok5; i++) { await sleep(20); ok5 = $(w, '#result').hidden === false; }
    ok(ok5, 'tanpa fetch, analisis tetap berjalan');
    ok(txt(w, '#error') === '', 'tanpa fetch tidak ada galat palsu', txt(w, '#error'));
  }

  /* ---------- 6. batas waktu bawaan masuk akal ---------- */
  {
    const w = mount({ Worker: silentWorker(), limits: null });
    const L = w.ENGINE_LIMITS;
    ok(L.idle >= 20000 && L.total >= 60000, 'batas waktu bawaan sabar untuk jaringan lambat', JSON.stringify(L));
    ok(L.search >= 120000, 'pencarian per posisi tetap longgar', L.search);
  }

  done('all engine resilience checks passed');
})();
