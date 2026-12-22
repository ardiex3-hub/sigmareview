'use strict';
/* TTS: dukungan, default mati, persistensi, pemilihan suara Indonesia, tombol. */
const H = require('./lib/harness');

const spoke = { spoken: [], cancelled: [] };
const speech = {
  getVoices: () => [{ lang: 'en-US', name: 'English' }, { lang: 'id-ID', name: 'Damayanti' }],
  speak: u => spoke.spoken.push({ text: u.text, voice: u.voice && u.voice.name, lang: u.lang }),
  cancel: () => spoke.cancelled.push(1),
  addEventListener() {}, removeEventListener() {}
};

const w = H.makeDom({ speech });
const run = code => w.eval(code);

const { ok, done } = H.reporter();
ok(run('Tts.supported') === true, 'dukungan suara terdeteksi');
ok(run('Tts.on') === false, 'default mati');
run("Tts.say('x')");
ok(spoke.spoken.length === 0, 'tidak bersuara saat mati');
run('Tts.toggle()');
ok(run('Tts.on') === true, 'toggle menyalakan');
ok(run("localStorage.getItem('caturlab.tts')") === 'on', 'pilihan tersimpan');
run("Tts.say('Halo')");
ok(spoke.spoken.length === 1, 'bersuara setelah dinyalakan', spoke.spoken.length);
ok(spoke.spoken[0] && spoke.spoken[0].voice === 'Damayanti', 'memilih suara Indonesia', spoke.spoken[0]);
ok(run('ttsBtn()').includes('On') && run('ttsBtn()').includes('aria-pressed="true"'), 'tombol mencerminkan On');
run('Tts.toggle()');
ok(run('Tts.on') === false, 'toggle mematikan');
ok(spoke.cancelled.length >= 1, 'mematikan menghentikan ucapan');
ok(run('ttsBtn()').includes('Off'), 'tombol mencerminkan Off');
/* suara neural/online harus menang atas suara lokal yang kaku */
const w2 = H.makeDom({ speech: {
  getVoices: () => [
    { lang: 'id-ID', name: 'eSpeak Indonesia', localService: true },
    { lang: 'id-ID', name: 'Damayanti', localService: true },
    { lang: 'id-ID', name: 'Microsoft Gadis Online (Natural)', localService: false },
    { lang: 'en-US', name: 'Google US English', localService: false }
  ],
  speak: u => spoke.spoken.push({ text: u.text, voice: u.voice && u.voice.name }),
  cancel() {}, addEventListener() {}, removeEventListener() {}
} });
w2.eval('Tts.toggle()');
w2.eval("Tts.say('Halo')");
const last = spoke.spoken[spoke.spoken.length - 1];
ok(last && last.voice === 'Microsoft Gadis Online (Natural)', 'memilih suara neural Indonesia, bukan eSpeak', last);

if (w.__errors.length) console.log('  (galat halaman)', w.__errors);
done('all TTS checks passed');
