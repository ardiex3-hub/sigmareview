'use strict';
/* Penilai posisi: model nilai yang menjelaskan diri sendiri.

   Yang dijaga di sini bukan "angkanya bagus menurut saya", melainkan sifat-sifat
   yang bisa dibuktikan: simetri warna (posisi cermin = negasi nilai), konsistensi
   total dengan jumlah kontribusi, arah materi & pion bebas, fase permainan,
   deteksi ancaman, pelatihan bobot dari data mesin, dan panel yang tetap jujur
   saat data mesin belum ada. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();

const w = H.makeDom({});
const doc = w.document;
const $ = id => doc.getElementById(id);
/* Penilai dideklarasikan sebagai const global di skrip klasik, jadi tidak muncul
   sebagai properti window — ambil lewat eval sekali saja. */
const Penilai = w.eval('Penilai');

/* Cermin: warna ditukar, papan dibalik, hak rok & giliran ikut ditukar.
   Kalau model benar-benar simetris, nilai(cermin) harus = -nilai(asli). */
function mirror(fen) {
  const [papan, giliran, rok, ep, half, full] = fen.split(' ');
  const baris = papan.split('/').reverse().map(r =>
    r.replace(/[a-zA-Z]/g, c => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())));
  const rokBaru = rok === '-' ? '-' : [...rok]
    .map(c => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))
    .sort((a, b) => 'KQkq'.indexOf(a) - 'KQkq'.indexOf(b)).join('');
  const epBaru = ep === '-' ? '-' : ep[0] + (9 - Number(ep[1]));
  return [baris.join('/'), giliran === 'w' ? 'b' : 'w', rokBaru, epBaru, half, full].join(' ');
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ITALIA = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
const AKHIR = '8/5pk1/6p1/8/3PK3/8/5P2/8 w - - 0 40';
const BEBAS = '8/8/4P3/8/8/8/8/K6k w - - 0 1';
const BEBAS_AWAL = '8/8/8/8/8/4P3/8/K6k w - - 0 1';
const TERIKAT = '4rk2/8/8/8/8/8/4N3/4K3 w - - 0 1'; /* kuda e2 terikat raja e1 vs benteng e8 */

(async () => {
  /* ---------- 1. bentuk modul ---------- */
  ok(!!Penilai, 'ada API Penilai');
  ok(Array.isArray(Penilai.KODE) && Penilai.KODE.length === 17, '17 ciri posisi', Penilai && Penilai.KODE.length);
  ok(Penilai.KODE.every(k => typeof Penilai.NAMA[k] === 'string' && Penilai.NAMA[k].length > 2), 'setiap ciri punya nama untuk dibaca');
  ok(Penilai.KODE.includes('materi') && Penilai.KODE.includes('pionBebas') && Penilai.KODE.includes('rajaAman'), 'ciri inti ada');
  ok(Penilai.bobotAwal().length === 17 && Penilai.bobotAwal()[0] === 100, 'bobot awal dari pengetahuan catur', Penilai.bobotAwal()[0]);

  /* ---------- 2. posisi awal: netral, hanya giliran yang bernilai ---------- */
  const fs0 = Penilai.fitur(START);
  ok(!!fs0, 'fitur posisi awal terbaca');
  ok(Math.abs(fs0.x.materi) < 1e-9 && Math.abs(fs0.x.pst) < 1e-6, 'posisi awal: materi & penempatan seimbang', [fs0.x.materi, fs0.x.pst]);
  ok(fs0.x.tempo === 1, 'giliran Putih dihargai kecil (+1 satuan)', fs0.x.tempo);
  const n0 = Penilai.nilai(START, null);
  ok(Math.abs(n0.total) <= 20, 'nilai posisi awal mendekati nol', n0.total);
  ok(fs0.fase === 'pembukaan', 'fase awal = pembukaan', fs0.fase);

  /* ---------- 3. simetri warna ---------- */
  for (const [nama, fen] of [['awal', START], ['Italia', ITALIA], ['akhir', AKHIR], ['pion bebas', BEBAS], ['terikat', TERIKAT]]) {
    const a = Penilai.nilai(fen, null), b = Penilai.nilai(mirror(fen), null);
    ok(a && b && a.total === -b.total, 'cermin: nilai(' + nama + ') = -nilai(cermin)', [a && a.total, b && b.total]);
  }

  /* ---------- 4. materi & penempatan bergerak ke arah yang benar ---------- */
  const TANPA_RATU = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  ok(Penilai.nilai(TANPA_RATU, null).total > 700, 'Hitam tanpa menteri: nilai sangat positif untuk Putih', Penilai.nilai(TANPA_RATU, null).total);
  const kudaTepi = Penilai.fitur('4k3/8/8/8/8/8/8/1N2K3 w - - 0 1');
  const kudaTengah = Penilai.fitur('4k3/8/8/8/4N3/8/8/4K3 w - - 0 1');
  ok(kudaTengah.x.pst > kudaTepi.x.pst, 'kuda di tengah lebih bernilai daripada kuda di tepi', [kudaTepi.x.pst, kudaTengah.x.pst]);

  /* ---------- 5. pion bebas makin berharga makin dekat promosi ---------- */
  const pb = Penilai.fitur(BEBAS).x.pionBebas, pba = Penilai.fitur(BEBAS_AWAL).x.pionBebas;
  ok(pb > pba, 'pion bebas di garis ke-6 lebih bernilai daripada di garis ke-3', [pba, pb]);

  /* ---------- 6. total = jumlah kontribusi (tidak ada angka tersembunyi) ---------- */
  {
    const bobot = Penilai.bobotAwal(), f = Penilai.fitur(ITALIA);
    const jumlah = Penilai.KODE.reduce((s, k, j) => s + bobot[j] * f.x[k], 0);
    ok(Math.round(jumlah) === Penilai.nilai(ITALIA, null).total, 'total sama dengan jumlah kontribusi ciri', [Math.round(jumlah), Penilai.nilai(ITALIA, null).total]);
    const kontribusi = Penilai.nilai(ITALIA, null).faktor.reduce((s, o) => s + o.cp, 0);
    ok(Math.abs(kontribusi) <= Math.abs(Penilai.nilai(ITALIA, null).total) + 20, 'daftar faktor tidak melebihi total', [kontribusi, Penilai.nilai(ITALIA, null).total]);
  }

  /* ---------- 7. fase ---------- */
  ok(Penilai.fitur(AKHIR).fase === 'akhir', 'fase akhir permainan dikenali', Penilai.fitur(AKHIR).fase);

  /* ---------- 8. ancaman: bidak tergantung terdeteksi, pion menggoda tidak ---------- */
  {
    const gantung = '4k3/8/8/3q4/4N3/8/8/4K3 w - - 0 1'; /* kuda e4 diserang menteri d5, tanpa pembela */
    const a = Penilai.ancaman(gantung, Penilai.fitur(gantung));
    ok(a.tergantung.length === 1 && a.tergantung[0].petak === 'e4', 'kuda yang bisa dimakan gratis dilaporkan', JSON.stringify(a.tergantung));
    const tenang = Penilai.ancaman(ITALIA, Penilai.fitur(ITALIA));
    ok(tenang.tergantung.length === 0, 'serangan ke pion e5 tidak dianggap bidak tergantung (2.Nf3 bukan taktik)', JSON.stringify(tenang.tergantung));
    ok(tenang.mati === null, 'tidak ada skakmat satu langkah di posisi tenang');
  }

  /* ---------- 9. rencana dari ciri posisi ---------- */
  {
    const plan = Penilai.rencana(Penilai.fitur(BEBAS), null);
    ok(plan.length > 0 && /pion bebas/.test(plan.join(' ')), 'pion bebas memunculkan rencana mendorongnya', plan);
    const planMesin = Penilai.rencana(Penilai.fitur(ITALIA), { pv: ['f1c4', 'f8c5', 'e1g1'] });
    ok(/garis mesin/.test(planMesin.join(' ')), 'garis mesin dipakai sebagai rencana bila ada', planMesin);
  }

  /* ---------- 10. pelatihan bobot (satu lapis, kuadrat terkecil) ---------- */
  {
    ok(Penilai.latih([]) === null, 'tanpa data: menolak melatih');
    ok(Penilai.latih([{ x: new Array(17).fill(0), y: 10 }]) === null, 'data terlalu sedikit: menolak melatih');

    /* data sintetis dari bobot yang diketahui -> harus dipulihkan */
    const fens = JSON.parse(w.eval(`(()=>{
      const out=[],c=new Chess();let s=11;
      const rnd=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648};
      for(let i=0;i<34;i++){const ms=c.moves({verbose:true});if(!ms.length)break;c.move(ms[Math.floor(rnd()*ms.length)]);out.push(c.fen())}
      return JSON.stringify(out)})()`));
    const asli = Penilai.bobotAwal();
    const contoh = fens.map(fen => {
      const f = Penilai.fitur(fen);
      return { x: Penilai.KODE.map(k => f.x[k]), y: Penilai.KODE.reduce((s, k, j) => s + asli[j] * f.x[k], 0) };
    });
    const hasil = Penilai.latih(contoh);
    ok(!!hasil, 'data cukup: pelatihan berjalan', hasil && hasil.n);
    if (hasil) {
      ok(hasil.n === 34, 'semua posisi dipakai', hasil.n);
      ok(hasil.r > 0.95, 'kecocokan dengan data sangat tinggi', hasil.r);
      ok(hasil.rmse < 30, 'galat sisa kecil (cp)', hasil.rmse);
      const iMat = Penilai.KODE.indexOf('materi');
      ok(Math.abs(hasil.bobot[iMat] - 100) < 25, 'bobot materi pulih di sekitar 100', hasil.bobot[iMat]);
      ok(hasil.bobot.every(v => Number.isFinite(v)), 'semua bobot berupa angka', hasil.bobot.filter(v => !Number.isFinite(v)));
    }
    /* data yang bertentangan dengan catur harus ditolak */
    const salah = contoh.map(d => ({ x: d.x, y: -100 * d.x[Penilai.KODE.indexOf('materi')] }));
    ok(Penilai.latih(salah) === null, 'bobot materi negatif ditolak (gerbang kewarasan)');
  }

  /* ---------- 11. panel: mesin ada / tidak ada / sembunyi ---------- */
  {
    const PGN = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7';
    const chess = new H.Chess();
    chess.load_pgn(PGN, { sloppy: true });
    const moves = chess.history({ verbose: true });
    const probe = new H.Chess();
    const positions = [{ fen: probe.fen(), cp: 20, best: 'e2e4', pv: ['e2e4', 'e7e5'], mat: 0 }];
    for (const m of moves) {
      probe.move(m);
      const f = Penilai.fitur(probe.fen());
      positions.push({ fen: probe.fen(), cp: Math.round(Penilai.KODE.reduce((s, k, j) => s + Penilai.bobotAwal()[j] * f.x[k], 0)), best: m.from + m.to, pv: [m.from + m.to, 'g8f6'], mat: 0 });
    }
    moves.forEach(m => { m.label = 1; m.loss = 0; m.acc = 95; m.best = m.from + m.to; });
    w.eval(`moves=${JSON.stringify(moves)};positions=${JSON.stringify(positions)};current=6;players={w:'Putih',b:'Hitam'};show('result');render(8)`);
    const box = $('penilai');
    ok(!!box, 'ada panel #penilai di halaman');
    ok(box.hidden === false, 'panel tampil saat review dibuka');
    const teks = box.textContent.replace(/\s+/g, ' ');
    ok(/Penilai posisi/.test(teks), 'judul panel muncul', teks.slice(0, 40));
    ok(/mesin/.test(teks), 'sumber angka disebut jujur', teks.slice(0, 80));
    ok(/[+−]\d,\d\d/.test(teks), 'angka nilai berformat desimal koma', teks.match(/[+−]\d,\d\d/));
    ok(/Ancaman/.test(teks) && /Rencana/.test(teks), 'ada baris ancaman dan rencana');
    ok(/permainan tengah|pembukaan|akhir permainan/.test(teks), 'fase permainan disebut', teks.slice(0, 120));
    ok(/materi/.test(teks), 'materi disebut di baris fase');
    const bar = box.querySelector('.nilaiBar i');
    ok(bar && /width:\s*\d+%/.test(bar.getAttribute('style') || ''), 'batang peluang digambar', bar && bar.getAttribute('style'));
    ok(/Peluang Putih \d+ persen/.test(box.querySelector('.nilaiBar').getAttribute('aria-label') || ''), 'batang punya label aksesibel');
    ok(box.querySelectorAll('.faktor').length > 0, 'faktor posisi dipecah per baris', box.querySelectorAll('.faktor').length);
    ok(/model belajar/.test(teks), 'bobot dilatih dari penilaian mesin game ini', teks.slice(0, 90));

    /* tanpa data mesin: panel tetap jujur menyebut model statis */
    w.eval('positions.forEach(p=>{delete p.cp});document.getElementById("penilai").__kunci="";render(8)');
    const teksModel = box.textContent.replace(/\s+/g, ' ');
    ok(/model statis|model belajar/.test(teksModel), 'tanpa mesin, sumber angka tetap disebut', teksModel.slice(0, 60));
    ok(box.hidden === false, 'panel tetap tampil tanpa data mesin');

    /* kembali ke beranda: panel ikut hilang */
    w.eval("show('home')");
    ok(box.hidden === true, 'panel disembunyikan di luar review');
  }

  /* ---------- 12. panel tidak boleh memperlambat navigasi ---------- */
  {
    const fens = JSON.parse(w.eval(`(()=>{
      const out=[],c=new Chess();let s=5;
      const rnd=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648};
      for(let i=0;i<40;i++){const ms=c.moves({verbose:true});if(!ms.length)break;c.move(ms[Math.floor(rnd()*ms.length)]);out.push(c.fen())}
      return JSON.stringify(out)})()`));
    const t0 = Date.now();
    for (const fen of fens) Penilai.fitur(fen);
    const ms = Date.now() - t0;
    ok(ms < 1500, '40 posisi baru dinilai di bawah 1,5 detik di jsdom', ms + ' ms');
    const t1 = Date.now();
    for (const fen of fens) Penilai.fitur(fen);
    ok(Date.now() - t1 < 40, 'penilaian kedua memakai cache (nyaris gratis)', Date.now() - t1 + ' ms');
  }

  /* ---------- 13. FEN rusak tidak boleh melempar ---------- */
  {
    let galat = null;
    try { Penilai.nilai('bukan-fen', null); Penilai.fitur('8/8/8/8/8/8/8/8 w - - 0 1'); } catch (e) { galat = e.message; }
    ok(!galat, 'FEN tidak sah tidak melempar galat', galat);
  }

  done('all position-assessor checks passed');
})();
