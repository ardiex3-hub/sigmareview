'use strict';
/* Suara natural (Piper): mesin bisa dipasang tanpa WebAssembly, unduhan
   dilaporkan sebagai progres, ucapan dipecah per kalimat, dan bila mesin gagal
   aplikasi tetap bersuara lewat suara bawaan peramban. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();

const makeSpeech = () => {
  const log = { spoken: [], cancelled: [] };
  return {
    log,
    speech: {
      getVoices: () => [{ lang: 'id-ID', name: 'Damayanti' }],
      speak: u => log.spoken.push(u.text),
      cancel: () => log.cancelled.push(1),
      addEventListener() {},
      removeEventListener() {}
    }
  };
};

const fakeEngine = (spy, fail) => ({
  id: 'id_ID-news_tts-medium',
  cached: async () => false,
  download: async cb => {
    spy.download++;
    if (fail) throw new Error('jaringan putus');
    cb({ total: 100, loaded: 30 });
    cb({ total: 100, loaded: 100 });
  },
  create: async () => {
    spy.create++;
    return {
      predict: async text => {
        spy.predict.push(text);
        return new Blob(['wav']);
      }
    };
  },
  play: async () => {
    spy.play++;
  },
  remove: async () => {
    spy.remove++;
  }
});

(async () => {
  /* ---------- 1. tanpa mesin: tetap memakai suara bawaan ---------- */
  const a = makeSpeech();
  const w = H.makeDom({ speech: a.speech });
  const run = code => w.eval(code);

  ok(run('NaturalVoice.available()') === false, 'mesin belum terpasang saat halaman dibuka');
  ok(run('NaturalVoice.status().phase') === 'none', 'status awal none');
  run('Tts.toggle()');
  ok(run("Tts.say('Halo dunia')") === undefined && a.log.spoken.length === 1, 'tanpa mesin memakai suara peramban');

  /* ---------- 2. pasang mesin tiruan ---------- */
  const spy = { download: 0, create: 0, play: 0, remove: 0, predict: [] };
  w.__eng = fakeEngine(spy, false);
  ok(run('NaturalVoice.attach(__eng)') === true, 'mesin bisa dipasang');
  ok(run('NaturalVoice.status().engine') === true, 'status melaporkan mesin ada');
  ok(run('NaturalVoice.status().phase') === 'idle', 'menunggu unduhan');
  ok(run("NaturalVoice.speak('Halo')") === false, 'belum bersuara sebelum model siap');

  /* ---------- 3. unduh + progres ---------- */
  const seen = [];
  w.__watch = st => seen.push(st.phase + ':' + Math.round(st.progress * 100));
  run('NaturalVoice.on(__watch)');
  const installed = await run('NaturalVoice.install()');
  ok(installed === true, 'unduhan selesai');
  ok(spy.download === 1, 'model diunduh sekali', spy.download);
  ok(spy.create === 1, 'sesi inferensi dibuat sekali', spy.create);
  ok(run('NaturalVoice.status().phase') === 'ready', 'status ready setelah unduhan');
  ok(run('NaturalVoice.status().installed') === true, 'model tercatat terpasang');
  ok(run('NaturalVoice.enabled') === true, 'suara natural otomatis aktif');
  ok(run("localStorage.getItem('caturlab.naturalvoice')") === 'on', 'pilihan tersimpan');
  ok(seen.some(s => s.startsWith('downloading')), 'progres unduhan dilaporkan', seen);
  ok(seen.some(s => s === 'ready:100') || seen.some(s => s.startsWith('ready')), 'status akhir dilaporkan', seen);

  /* ---------- 4. ucapan lewat mesin, bukan speechSynthesis ---------- */
  const before = a.log.spoken.length;
  ok(run("NaturalVoice.speak('Halo. Apa kabar?')") === true, 'mesin menangani ucapan');
  await new Promise(r => setTimeout(r, 20));
  ok(spy.predict.length === 1 && spy.predict[0] === 'Halo. Apa kabar?', 'teks pendek jadi satu inferensi', spy.predict);
  ok(spy.play === 1, 'audio diputar', spy.play);
  ok(a.log.spoken.length === before, 'speechSynthesis tidak dipakai lagi');

  run("Tts.say('Langkah bagus. Pertahankan tekanan.')");
  await new Promise(r => setTimeout(r, 20));
  ok(spy.predict.length === 2, 'Tts.say diteruskan ke mesin', spy.predict.length);

  /* ---------- 5. pemecahan kalimat panjang ---------- */
  const sentence = 'Satu kalimat cukup panjang untuk diuji. ';
  const long = await run(`NaturalVoice.__test.chunks(${JSON.stringify(sentence.repeat(6))})`);
  ok(long.length >= 2, 'teks panjang dipecah', long.length);
  ok(long.every(t => t.length <= 190), 'tiap potongan tetap pendek', long.map(t => t.length));
  ok(long.join(' ') === sentence.repeat(6).trim(), 'tidak ada kata yang hilang saat dipecah', long.join(' ').length);
  ok((await run('NaturalVoice.__test.chunks(12345)')).length === 1, 'angka pun tidak membuat gagal');

  /* ---------- 6. sakelar mati mengembalikan suara peramban ---------- */
  run('NaturalVoice.setEnabled(false)');
  ok(run('NaturalVoice.enabled') === false, 'bisa dimatikan');
  ok(run("NaturalVoice.speak('Halo')") === false, 'tidak bersuara saat nonaktif');
  const before2 = a.log.spoken.length;
  run("Tts.say('Halo lagi')");
  ok(a.log.spoken.length === before2 + 1, 'kembali ke suara bawaan');
  run('NaturalVoice.setEnabled(true)');
  ok(run('NaturalVoice.enabled') === true, 'bisa dinyalakan lagi');

  /* ---------- 7. tombol dan bilah progres ---------- */
  const markup = run('ttsBtn()');
  ok(markup.includes('nvBtn') && markup.includes('nvProg'), 'panel coach memuat tombol suara natural', markup.slice(0, 60));
  w.__painted = [];
  run('NaturalVoice.on(paintVoice)');
  ok(run("nvLabel(NaturalVoice.status())").includes('aktif'), 'label menyebut aktif');
  run('NaturalVoice.setEnabled(false)');
  ok(run("nvLabel(NaturalVoice.status())").includes('nonaktif'), 'label menyebut nonaktif');

  /* ---------- 8. lupakan model ---------- */
  const forgotten = await run('NaturalVoice.forget()');
  ok(forgotten === true, 'model bisa dihapus');
  ok(spy.remove === 1, 'berkas model dihapus dari perangkat', spy.remove);
  ok(run('NaturalVoice.status().phase') === 'idle', 'kembali menunggu unduhan');
  ok(run('NaturalVoice.status().installed') === false, 'model tidak lagi tercatat');
  ok(run("localStorage.getItem('caturlab.naturalvoice')") === 'off', 'pilihan dimatikan');

  /* ---------- 9. unduhan gagal: pesan jelas, suara bawaan tetap jalan ---------- */
  const b = makeSpeech();
  const w2 = H.makeDom({ speech: b.speech });
  const spy2 = { download: 0, create: 0, play: 0, remove: 0, predict: [] };
  w2.__eng = fakeEngine(spy2, true);
  w2.eval('NaturalVoice.attach(__eng)');
  w2.eval('Tts.toggle()');
  const failed = await w2.eval('NaturalVoice.install()');
  ok(failed === false, 'unduhan gagal dilaporkan');
  ok(w2.eval('NaturalVoice.status().phase') === 'error', 'status error');
  ok(/jaringan putus/.test(w2.eval('NaturalVoice.status().error')), 'alasan kegagalan disebut', w2.eval('NaturalVoice.status().error'));
  ok(w2.eval('NaturalVoice.enabled') === false, 'tidak aktif setelah gagal');
  ok(w2.eval("nvLabel(NaturalVoice.status())").includes('gagal'), 'label memberi tahu gagal');
  w2.eval("Tts.say('Halo')");
  ok(b.log.spoken.length === 1, 'suara bawaan dipakai saat mesin gagal');
  ok(spy2.predict.length === 0, 'mesin tidak dipanggil saat gagal');

  if (w.__errors.length) console.log('  (galat halaman)', w.__errors);
  if (w2.__errors.length) console.log('  (galat halaman 2)', w2.__errors);
  done('all natural voice checks passed');
})();
