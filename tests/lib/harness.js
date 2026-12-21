'use strict';
/* Harness bersama untuk semua tes CaturLab.

   Inti: halaman uji dibangun dari index.html yang ASLI, dengan setiap <script src>
   lokal disisipkan kembali secara inline. Jadi kalau index.html memuat berkas yang
   tidak ada, tes langsung gagal — bukan diam-diam lulus. Skrip CDN (chess.js) tidak
   diambil dari jaringan: chess.js npm disuntikkan langsung ke window. */

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Chess } = require('chess.js');

const ROOT = path.resolve(__dirname, '..', '..');

const indexHtml = () => fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const readRel = rel => fs.readFileSync(path.join(ROOT, rel.replace(/^\.\//, '')), 'utf8');

/* Skrip lokal yang dimuat index.html, berurutan. */
function localScripts() {
  return [...indexHtml().matchAll(/<script[^>]*\ssrc="((?!https?:)[^"]+)"/g)].map(m => m[1]);
}

/* index.html dengan semua skrip lokal di-inline (urutan tetap), supaya jsdom
   tidak perlu jaringan dan kegagalan memuat berkas terlihat jelas. */
function pageHtml() {
  return indexHtml().replace(/<script([^>]*?)\ssrc="((?!https?:)([^"]+))"([^>]*?)><\/script>/g, (m, a, src) => {
    const file = path.join(ROOT, src.replace(/^\.\//, ''));
    if (!fs.existsSync(file)) throw new Error(`index.html memuat ${src} yang tidak ada`);
    return `<script>${readRel(src)}</script>`;
  });
}

/* Stub lingkungan yang selalu dibutuhkan aplikasi di jsdom. */
function stubs(w, opts) {
  opts = opts || {};
  w.Chess = opts.Chess || Chess;
  w.matchMedia = () => ({
    matches: false, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}
  });
  if (w.HTMLDialogElement) {
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  }
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : () => {}),
    set: (t, k, v) => { t[k] = v; return true; }
  });
  w.HTMLCanvasElement.prototype.getContext = () => ctx;
  w.HTMLCanvasElement.prototype.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 600, height: 90, right: 600, bottom: 90, x: 0, y: 0 });
  Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return 600; } });
  Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return 90; } });
}

/* Bikin window uji. opts: {Worker, fetch, speech, html, Chess} */
function makeDom(opts) {
  opts = opts || {};
  const errors = [];
  const vc = new VirtualConsole();
  for (const level of ['log', 'info', 'warn', 'error']) {
    vc.on(level, (...args) => console[level === 'log' ? 'log' : level](...args));
  }
  vc.on('jsdomError', e => errors.push(String((e && e.message) || e)));
  const dom = new JSDOM(opts.html || pageHtml(), {
    runScripts: 'dangerously',
    url: 'http://localhost/',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      stubs(w, opts);
      if (opts.Worker) w.Worker = opts.Worker;
      w.fetch = opts.fetch || (() => Promise.reject(new Error('tidak ada data pembukaan')));
      if (opts.speech) {
        w.speechSynthesis = opts.speech;
        w.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
      }
      w.addEventListener('error', e => errors.push('window.error: ' + (e.message || e.error)));
      if (opts.beforeParse) opts.beforeParse(w);
    }
  });
  dom.window.__errors = errors;
  return dom.window;
}

/* Mesin tiruan: menjawab uciok, lalu skor dari EVALS (fen -> {cp,best}).
   Bisa dipakai untuk analisis penuh maupun analisis live. */
function fakeWorker(EVALS) {
  const state = { instances: 0 };
  class FakeWorker {
    constructor() {
      this.onmessage = null;
      this.onerror = null;
      this.searching = false;
      this.best = 'e2e4';
      state.instances++;
      setTimeout(() => this.emit('uciok'), 1);
    }
    emit(s) { if (this.onmessage) this.onmessage({ data: s }); }
    terminate() { clearTimeout(this.timer); this.searching = false; }
    postMessage(msg) {
      if (msg === 'uci') { this.emit('uciok'); return; }
      if (msg === 'stop') {
        clearTimeout(this.timer);
        if (this.searching) { this.searching = false; this.emit('bestmove ' + this.best); }
        return;
      }
      if (msg.startsWith('position fen ')) { this.fen = msg.slice(13); return; }
      if (msg.startsWith('go depth ')) {
        const d = +msg.slice(9);
        this.searching = true;
        const e = (EVALS && EVALS.get(this.fen)) || { cp: 0, best: 'e2e4' };
        this.timer = setTimeout(() => {
          if (!this.searching) return;
          this.best = e.best;
          this.emit(`info depth ${d} seldepth 12 score cp ${e.cp} nodes 4000 nps 800000 pv ${e.best}`);
          this.searching = false;
          this.emit('bestmove ' + e.best);
        }, 5);
      }
    }
  }
  FakeWorker.instances = () => state.instances;
  return FakeWorker;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Pelapor hasil yang seragam. */
function reporter() {
  let bad = 0;
  const ok = (cond, label, extra) => {
    const show = extra === undefined ? '' : (typeof extra === 'object' ? JSON.stringify(extra) : String(extra)).slice(0, 300);
    console.log((cond ? '  OK   ' : '  FAIL ') + label + (cond ? '' : ' ' + show));
    if (!cond) bad++;
  };
  const done = name => {
    console.log('\n  RESULT: ' + (bad ? bad + ' failing' : name));
    process.exitCode = bad ? 1 : 0;
    return bad;
  };
  return { ok, done, count: () => bad };
}

module.exports = { ROOT, indexHtml, readRel, localScripts, pageHtml, makeDom, stubs, fakeWorker, sleep, reporter, Chess };
