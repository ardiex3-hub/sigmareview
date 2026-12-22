'use strict';
/* Suara bidak: berkas WAV asli harus ada, sehat, dan diputar lewat Web Audio —
   dengan bunyi sintetis lama tetap menjadi jaring pengaman kalau berkas gagal
   dimuat atau peramban tidak punya AudioContext. */

const fs = require('fs');
const path = require('path');
const H = require('./lib/harness');

const { ok, done } = H.reporter();
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'assets', 'sfx');

/* ---------- 1. berkas suara ---------- */
const FILES = {
  'move.wav': [40, 260],
  'capture.wav': [60, 400],
  'castle.wav': [100, 500],
  'check.wav': [60, 350],
  'promote.wav': [300, 800],
  'mate.wav': [400, 1000],
  'correct.wav': [120, 450],
  'wrong.wav': [150, 600]
};

function wav(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  let off = 12, fmt = null, data = null;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      fmt = {
        format: buf.readUInt16LE(off + 8),
        channels: buf.readUInt16LE(off + 10),
        rate: buf.readUInt32LE(off + 12),
        bits: buf.readUInt16LE(off + 22)
      };
    } else if (id === 'data') {
      data = { start: off + 8, size: Math.min(size, buf.length - off - 8) };
    }
    off += 8 + size + (size % 2);
  }
  if (!fmt || !data) return null;
  const n = Math.floor(data.size / 2);
  let peak = 0, sum = 0, dc = 0;
  for (let i = 0; i < n; i++) {
    const v = buf.readInt16LE(data.start + i * 2) / 32768;
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
    dc += v;
  }
  return {
    seconds: n / fmt.rate,
    bytes: buf.length,
    fmt,
    peak,
    rms: Math.sqrt(sum / Math.max(n, 1)),
    dc: dc / Math.max(n, 1)
  };
}

let totalBytes = 0;
for (const [name, [minMs, maxMs]] of Object.entries(FILES)) {
  const file = path.join(DIR, name);
  if (!fs.existsSync(file)) {
    ok(false, `berkas ${name} ada`);
    continue;
  }
  const w = wav(file);
  totalBytes += w ? w.bytes : 0;
  if (!w) {
    ok(false, `${name} adalah WAV yang bisa dibaca`);
    continue;
  }
  const ms = w.seconds * 1000;
  ok(ms >= minMs && ms <= maxMs, `${name} panjangnya wajar (${Math.round(ms)} ms)`, Math.round(ms));
  ok(w.fmt.channels === 1 && w.fmt.rate === 22050 && w.fmt.bits === 16,
    `${name} mono 22050 Hz 16-bit`, `${w.fmt.channels}ch ${w.fmt.rate}Hz ${w.fmt.bits}bit`);
  ok(w.peak > 0.3 && w.peak <= 1, `${name} ada isinya (puncak ${w.peak.toFixed(2)})`, w.peak.toFixed(3));
  ok(w.rms > 0.02, `${name} tidak senyap (RMS ${w.rms.toFixed(3)})`, w.rms.toFixed(3));
  ok(Math.abs(w.dc) < 0.02, `${name} tanpa DC offset`, w.dc.toFixed(4));
  ok(w.bytes < 40 * 1024, `${name} tetap ringan (${Math.round(w.bytes / 1024)} KB)`, w.bytes);
}
ok(totalBytes < 160 * 1024, `total delapan berkas di bawah 160 KB (${Math.round(totalBytes / 1024)} KB)`, totalBytes);

/* ---------- 2. pemutaran di jsdom ---------- */
function fakeAudio(ctx) {
  return class {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.sampleRate = 22050;
      this.destination = { name: 'keluaran' };
      ctx.created++;
    }
    resume() {}
    createBufferSource() {
      const src = {
        buffer: null,
        playbackRate: { value: 1 },
        connectedTo: null,
        connect(n) { src.connectedTo = n; return n; },
        start() { ctx.started.push({ id: src.buffer && src.buffer.id, rate: src.playbackRate.value, gain: src.connectedTo && src.connectedTo.gain.value }); }
      };
      ctx.sources.push(src);
      return src;
    }
    createGain() {
      const g = { gain: { value: 1 }, connect(n) { return n; } };
      return g;
    }
    createBuffer(ch, n) {
      ctx.raw++;
      const data = new Float32Array(n);
      return { id: 'sintetis', length: n, getChannelData: () => data };
    }
    createOscillator() {
      ctx.osc++;
      return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(n) { return n; }, start() {}, stop() {} };
    }
    createBiquadFilter() {
      return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect(n) { return n; } };
    }
    decodeAudioData(buf, ok2) {
      ctx.decoded++;
      setTimeout(() => ok2({ id: 'sampel-' + ctx.decoded, duration: 0.1 }), 0);
    }
  };
}

const tick = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const ctx = { created: 0, started: [], sources: [], decoded: 0, raw: 0, osc: 0 };
  const asked = [];
  const fetchStub = url => {
    if (/assets\/sfx\//.test(url)) asked.push(url);
    if (/wrong\.wav$/.test(url)) return Promise.resolve({ ok: false, status: 404 });
    return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(2048)) });
  };
  const w = H.makeDom({
    fetch: fetchStub,
    beforeParse(win) { win.AudioContext = fakeAudio(ctx); }
  });

  ok(w.eval('Sound.ready') === 0, 'belum ada sampel sebelum dimuat');
  w.eval("Sound.play('move')");
  ok(ctx.raw >= 1 && ctx.started.length === 0, 'sebelum dimuat memakai bunyi sintetis', { raw: ctx.raw, started: ctx.started.length });

  w.eval('Sound.warm()');
  const ready = await w.eval('Sound.__test.load()');
  ok(ready === 7, 'tujuh dari delapan berkas berhasil dimuat', ready);
  ok(asked.length === 8, 'kedelapan berkas bunyi diminta sekali', asked.length);
  ok(asked.every(u => /^\.\/assets\/sfx\/[a-z]+\.wav$/.test(u)), 'URL menunjuk ke assets/sfx', asked.slice(0, 2));
  ok(ctx.decoded === 7, 'setiap berkas di-decode sekali', ctx.decoded);

  ctx.started.length = 0;
  ctx.raw = 0;
  await tick(80);
  w.eval("Sound.play('capture')");
  ok(ctx.started.length === 1, 'tangkapan diputar dari sampel', ctx.started.length);
  ok(ctx.started[0] && String(ctx.started[0].id).startsWith('sampel-'), 'sumber memakai buffer hasil decode', ctx.started[0]);
  ok(ctx.raw === 0, 'tidak ada bunyi sintetis saat sampel tersedia');

  ctx.started.length = 0;
  w.eval("Sound.play('move')");
  await tick(80);
  w.eval("Sound.play('move')");
  ok(ctx.started.length === 1, 'dua langkah dalam 60 ms tidak menumpuk', ctx.started.length);

  /* berkas yang gagal (wrong.wav) kembali ke sintetis */
  ctx.started.length = 0;
  ctx.raw = 0;
  ctx.osc = 0;
  await tick(80);
  w.eval("Sound.play('wrong')");
  ok(ctx.osc >= 1 && ctx.started.length === 0, 'berkas gagal dimuat jatuh ke bunyi sintetis', { osc: ctx.osc, started: ctx.started.length });

  /* variasi nada kecil supaya tidak terdengar seperti mesin */
  ctx.started.length = 0;
  await tick(80);
  w.eval("Sound.play('capture')");
  const rate = ctx.started[0] ? ctx.started[0].rate : 1;
  ok(rate >= 0.95 && rate <= 1.05 && rate !== 1, 'kecepatan sampel divariasikan sedikit', rate);

  /* sakelar mati benar-benar diam */
  w.eval('Sound.toggle()');
  ctx.started.length = 0;
  ctx.raw = 0;
  await tick(80);
  w.eval("Sound.play('capture')");
  ok(ctx.started.length === 0 && ctx.raw === 0, 'tidak bersuara saat dimatikan', { started: ctx.started.length, raw: ctx.raw });
  w.eval('Sound.toggle()');

  if (w.__errors.length) console.log('  (galat halaman)', w.__errors);
  done('all chess sound checks passed');
})();
