'use strict';
/* Impor permainan dari akun Lichess/Chess.com: parsing, jaringan, dan UI.
   Semua jaringan diganti stub, jadi tes ini tidak pernah menyentuh internet. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();
const sleep = H.sleep;

const LICHESS_PGN = `[Event "Test Arena"]
[Site "https://lichess.org/abcdefgh"]
[Date "2026.11.25"]
[White "Alpha"]
[Black "Beta"]
[Result "1-0"]
[ECO "C20"]
[Opening "King's Pawn Game"]
[TimeControl "180+0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0

[Event "Test Arena"]
[Site "https://lichess.org/12345678"]
[Date "2026.11.24"]
[White "Gamma"]
[Black "Delta"]
[Result "0-1"]
[ECO "A00"]
[Opening "Polish Opening"]

1. b4 e5 2. Bb2 Bxb4 3. Bxe5 Nf6 0-1`;

const CHESSCOM_MONTH = {
  games: [
    {
      url: 'https://www.chess.com/game/live/111', rules: 'chess', time_class: 'blitz', end_time: 1764547200,
      white: { username: 'Hikaru', rating: 3300, result: 'win' },
      black: { username: 'Rival', rating: 3200, result: 'resigned' },
      pgn: '[Event "Live Chess"]\n[Site "Chess.com"]\n[White "Hikaru"]\n[Black "Rival"]\n[Result "1-0"]\n[ECO "C50"]\n[ECOUrl "https://www.chess.com/openings/Italian-Game"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 1-0'
    },
    {
      url: 'https://www.chess.com/game/daily/222', rules: 'chess', time_class: 'daily', end_time: 1764460800,
      white: { username: 'Sam', rating: 1500, result: 'resigned' },
      black: { username: 'Hikaru', rating: 3300, result: 'win' },
      pgn: '[Event "Daily"]\n[Site "Chess.com"]\n[White "Sam"]\n[Black "Hikaru"]\n[Result "0-1"]\n\n1. d4 d5 2. c4 e6 0-1'
    },
    {
      url: 'https://www.chess.com/game/live/333', rules: 'chess960', time_class: 'blitz', end_time: 1764374400,
      white: { username: 'X', result: 'win' }, black: { username: 'Y', result: 'checkmated' },
      pgn: '[Event "960"]\n\n1. e4 1-0'
    }
  ]
};

/* ---------- stub jaringan ---------- */
const res = (body, status) => ({
  ok: (status || 200) < 400,
  status: status || 200,
  text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
  json: () => Promise.resolve(typeof body === 'string' ? JSON.parse(body) : body)
});
function routes(map) {
  const calls = [];
  const fn = (url, init) => {
    calls.push(String(url));
    const key = Object.keys(map).find(k => String(url).includes(k));
    if (!key) return Promise.reject(TypeError('Failed to fetch'));
    const r = map[key];
    return typeof r === 'function' ? r(url, init) : Promise.resolve(r);
  };
  fn.calls = calls;
  return fn;
}
const OPENINGS = 'openings.txt';
const book = () => ({ [OPENINGS]: () => Promise.reject(new Error('tanpa buku')) });

function mount(extra) {
  const f = routes(Object.assign({}, book(), extra));
  const w = H.makeDom({ Worker: H.fakeWorker(new Map()), fetch: f });
  w.__fetch = f;
  return w;
}
const $$ = (w, sel) => [...w.document.querySelectorAll(sel)];
const txt = (w, sel) => (w.document.querySelector(sel) || {}).textContent || '';

/* ---------- 1. parsing murni ---------- */
{
  const w = mount({});
  const g = w.Importer.parseLichess(LICHESS_PGN);
  ok(g.length === 2, 'PGN Lichess dipecah jadi 2 permainan', g.length);
  ok(g[0].white === 'Alpha' && g[0].black === 'Beta' && g[0].result === '1-0', 'tag pemain & hasil terbaca', g[0].white + '/' + g[0].black);
  ok(g[0].date === '2026-11-25', 'tanggal dinormalkan menjadi YYYY-MM-DD', g[0].date);
  ok(g[0].opening === "King's Pawn Game", 'nama pembukaan terbaca', g[0].opening);
  ok(g[0].url === 'https://lichess.org/abcdefgh', 'tautan permainan hanya bila berbentuk sah', g[0].url);
  ok(g[0].pgn.startsWith('[Event "Test Arena"]') && /Qxf7#/.test(g[0].pgn), 'PGN utuh ikut tersimpan');

  const cc = w.Importer.parseChessCom(CHESSCOM_MONTH);
  ok(cc.length === 2, 'varian chess960 disaring, 2 permainan tersisa', cc.length);
  ok(cc[0].result === '1-0' && cc[1].result === '0-1', 'hasil Chess.com disusun dari status kedua pemain', cc.map(x => x.result).join(','));
  ok(cc[0].opening === 'Italian Game', 'nama pembukaan dari ECOUrl', cc[0].opening);
  ok(/^\d{4}-\d{2}-\d{2}$/.test(cc[0].date), 'tanggal dari end_time', cc[0].date);
  ok(cc[0].tc === 'blitz', 'kontrol waktu terbaca', cc[0].tc);
  ok(w.Importer.parseChessCom({ games: [] }).length === 0, 'arsip kosong tidak melempar galat');
}

/* ---------- 2. UI Lichess ---------- */
(async () => {
  {
    const w = mount({ 'lichess.org/api/games/user/': () => res(LICHESS_PGN) });
    await sleep(30);
    w.document.getElementById('importUser').value = 'Alpha';
    w.document.getElementById('importGo').click();
    await sleep(40);
    const items = $$(w, '.impGame');
    ok(items.length === 2, 'dua permainan muncul di daftar', items.length);
    ok(/Alpha/.test(items[0].textContent) && /Beta/.test(items[0].textContent), 'nama pemain tampil di daftar', items[0].textContent);
    ok(/2 permainan terbaru dari Lichess/.test(txt(w, '#importMsg')), 'pesan jumlah permainan jelas', txt(w, '#importMsg'));
    ok(w.__fetch.calls.filter(c => c.includes('lichess')).length === 1, 'cukup satu permintaan untuk Lichess', w.__fetch.calls);
    ok(/max=10/.test(w.__fetch.calls.find(c => c.includes('lichess'))), 'permintaan dibatasi 10 permainan');

    items[1].click();
    await sleep(30);
    ok(/1\. b4 e5/.test(w.document.getElementById('pgn').value), 'PGN pilihan masuk ke kolom utama', w.document.getElementById('pgn').value.slice(0, 40));
    ok(w.document.getElementById('progress').hidden === false, 'review langsung dimulai setelah memilih permainan');
    ok(w.document.getElementById('clear').hidden === false, 'tombol Hapus muncul karena kolom terisi');

    /* klik ulang dalam 60 detik memakai memori, bukan jaringan */
    const lichessCalls = () => w.__fetch.calls.filter(c => c.includes('lichess')).length;
    const afterFirst = lichessCalls();
    w.document.getElementById('importGo').click();
    await sleep(30);
    ok(lichessCalls() === afterFirst, 'klik ulang tidak menembak API lagi (cache 60 detik)', lichessCalls() - afterFirst);
    ok(/tanpa permintaan baru/.test(txt(w, '#importMsg')), 'pemakaian memori dijelaskan ke pengguna', txt(w, '#importMsg'));

    /* username tidak sah: tidak boleh ada permintaan jaringan */
    const before = w.__fetch.calls.filter(c => c.includes('lichess')).length;
    w.document.getElementById('importUser').value = 'a';
    w.document.getElementById('importGo').click();
    await sleep(20);
    ok(/Username tidak valid/.test(txt(w, '#importMsg')), 'username terlalu pendek ditolak', txt(w, '#importMsg'));
    ok(w.__fetch.calls.filter(c => c.includes('lichess')).length === before, 'username tidak sah tidak memicu permintaan', w.__fetch.calls.length - before);
  }

  /* ---------- 3. 404 dan kegagalan CORS ---------- */
  {
    const w = mount({ 'lichess.org/api/games/user/': () => res('', 404) });
    await sleep(30);
    w.document.getElementById('importUser').value = 'tidakada';
    w.document.getElementById('importGo').click();
    await sleep(40);
    ok(/tidak ditemukan di Lichess/.test(txt(w, '#importMsg')), 'akun tidak ada diberi tahu dengan jelas', txt(w, '#importMsg'));
    ok($$(w, '.impGame').length === 0, 'daftar tetap kosong saat akun tidak ada');
  }
  {
    const w = mount({ 'lichess.org/api/games/user/': () => Promise.reject(TypeError('Failed to fetch')) });
    await sleep(30);
    w.document.getElementById('importUser').value = 'Alpha';
    w.document.getElementById('importGo').click();
    await sleep(40);
    const msg = txt(w, '#importMsg');
    ok(/Tidak bisa menghubungi Lichess/.test(msg), 'kegagalan jaringan dijelaskan', msg);
    ok(/Periksa koneksi/.test(msg), 'saran periksa koneksi diberikan');
    const link = w.document.querySelector('#importMsg a');
    ok(link && /lichess\.org\/@\/Alpha(\/all)?$/.test(link.getAttribute('href')), 'ada tautan ke permainan di Lichess', link && link.getAttribute('href'));
  }

  /* ---------- 4. UI Chess.com ---------- */
  {
    const w = mount({
      'games/archives': () => res({ archives: ['https://api.chess.com/pub/player/hikaru/games/2026/10'] }),
      'games/2026/10': () => res(CHESSCOM_MONTH)
    });
    await sleep(30);
    w.document.querySelector('[data-site="chesscom"]').click();
    await sleep(20);
    ok(w.document.querySelector('[data-site="chesscom"]').getAttribute('aria-pressed') === 'true', 'tombol sumber Chess.com aktif');
    ok(w.document.querySelector('[data-site="lichess"]').getAttribute('aria-pressed') === 'false', 'tombol sumber lain nonaktif');
    w.document.getElementById('importUser').value = 'Hikaru';
    w.document.getElementById('importGo').click();
    await sleep(60);
    ok($$(w, '.impGame').length === 2, 'dua permainan Chess.com tampil', $$(w, '.impGame').length);
    ok(/Hikaru/.test(txt(w, '.impGame')), 'nama pemain tampil', txt(w, '.impGame'));
    const urls = w.__fetch.calls.filter(c => c.includes('chess.com'));
    ok(urls.length === 2, 'dua permintaan: arsip lalu satu bulan', urls.length);
    ok(/player\/hikaru\//.test(urls[0]), 'username dihuruf-kecilkan (Chess.com mengalihkan bila tidak)', urls[0]);
    /* end_time 1764547200 (Hikaru/Rival) lebih baru dari 1764460800 (Sam/Hikaru) */
    ok(w.Importer.games[0].white === 'Hikaru', 'daftar diurutkan dari yang terbaru (end_time)', w.Importer.games[0].white);
    ok(w.Importer.games[1].white === 'Sam', 'permainan lebih lama ada di urutan kedua', w.Importer.games[1].white);
    ok(w.Importer.games[0].pgn.includes('3. Bc4'), 'PGN Chess.com tersimpan utuh');

    w.document.querySelector('.impGame').click();
    await sleep(30);
    ok(/1\. e4 e5 2\. Nf3 Nc6 3\. Bc4/.test(w.document.getElementById('pgn').value), 'memilih permainan mengisi kolom PGN');
  }

  /* ---------- 5. Chess.com memblokir CORS: beri jalan mundur ---------- */
  {
    const w = mount({ 'api.chess.com/pub/player/': () => Promise.reject(TypeError('Failed to fetch')) });
    await sleep(30);
    w.document.querySelector('[data-site="chesscom"]').click();
    w.document.getElementById('importUser').value = 'hikaru';
    w.document.getElementById('importGo').click();
    await sleep(40);
    const msg = txt(w, '#importMsg');
    ok(/Tidak bisa menghubungi Chess.com/.test(msg), 'pemblokiran Chess.com dijelaskan', msg);
    const link = w.document.querySelector('#importMsg a');
    ok(link && /games\/archive\/hikaru$/.test(link.getAttribute('href')), 'ada tautan ke halaman arsip akun', link && link.getAttribute('href'));
    ok(link && link.getAttribute('target') === '_blank' && link.getAttribute('rel') === 'noopener', 'tautan arsip aman (tab baru, noopener)');
    ok(/tempel/i.test(msg), 'pesan menyarankan menempel PGN manual');
  }

  /* ---------- 6. akun tanpa permainan ---------- */
  {
    const w = mount({ 'lichess.org/api/games/user/': () => res('') });
    await sleep(30);
    w.document.getElementById('importUser').value = 'kosong';
    w.document.getElementById('importGo').click();
    await sleep(40);
    ok(/Belum ada permainan publik/.test(txt(w, '#importMsg')), 'akun tanpa permainan diberi tahu', txt(w, '#importMsg'));
  }

  /* ---------- 7. tombol tidak bisa diklik ganda saat memuat ---------- */
  {
    let release; const gate = new Promise(r => { release = r; });
    const w = mount({ 'lichess.org/api/games/user/': () => gate.then(() => res(LICHESS_PGN)) });
    await sleep(30);
    w.document.getElementById('importUser').value = 'Alpha';
    w.document.getElementById('importGo').click();
    await sleep(10);
    const go = w.document.getElementById('importGo');
    ok(go.disabled === true && go.getAttribute('aria-busy') === 'true', 'tombol terkunci selama memuat', go.disabled);
    ok(/Mengambil permainan dari Lichess/.test(txt(w, '#importMsg')), 'status memuat terlihat');
    go.click();
    await sleep(10);
    ok(w.__fetch.calls.filter(c => c.includes('lichess')).length === 1, 'klik kedua diabaikan saat masih memuat', w.__fetch.calls.length);
    release();
    await sleep(40);
    ok(go.disabled === false, 'tombol terbuka lagi setelah selesai');
    ok($$(w, '.impGame').length === 2, 'daftar terisi setelah permintaan selesai');
  }

  /* ---------- 8. Enter di kolom username tidak mengirim form ---------- */
  {
    const w = mount({ 'lichess.org/api/games/user/': () => res(LICHESS_PGN) });
    await sleep(30);
    const input = w.document.getElementById('importUser');
    input.value = 'Alpha';
    input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await sleep(40);
    ok(w.document.getElementById('progress').hidden === true, 'Enter tidak memulai review PGN kosong');
    ok($$(w, '.impGame').length === 2, 'Enter menjalankan pengambilan permainan');
    ok(w.document.getElementById('error').textContent === '', 'tidak ada pesan galat palsu', w.document.getElementById('error').textContent);
  }

  /* ---------- 9. banyak bulan Chess.com: yang terbaru tidak boleh hilang ----------
     Bulan terbaru sering hanya berisi beberapa permainan, sedangkan N=10. Dulu
     larik gabungan (bulan baru dulu, isi bulan lama->baru) dipotong slice(-N)
     lalu di-reverse: potongannya jatuh di bulan LAMA, dan permainan paling baru
     malah terbuang. */
  {
    const game = (name, day, month) => ({
      url: 'https://www.chess.com/game/live/' + name, rules: 'chess', time_class: 'blitz',
      end_time: Date.UTC(2026, month - 1, day) / 1000,
      white: { username: name, result: 'win' }, black: { username: name + '_b', result: 'resigned' },
      pgn: `[White "${name}"]\n[Black "${name}_b"]\n\n1. e4 e5 1-0`
    });
    const DEC = { games: [game('des10', 10, 12), game('des11', 11, 12), game('des12', 12, 12)] };
    const NOV = { games: Array.from({ length: 8 }, (_, i) => game('nov' + (20 - i), 20 - i, 11)) };
    const w = mount({
      'games/archives': () => res({ archives: [
        'https://api.chess.com/pub/player/hikaru/games/2026/10',
        'https://api.chess.com/pub/player/hikaru/games/2026/11',
        'https://api.chess.com/pub/player/hikaru/games/2026/12'] }),
      'games/2026/12': () => res(DEC),
      'games/2026/11': () => res(NOV),
      'games/2026/10': () => res({ games: [] })
    });
    await sleep(30);
    w.document.querySelector('[data-site="chesscom"]').click();
    w.document.getElementById('importUser').value = 'hikaru';
    w.document.getElementById('importGo').click();
    await sleep(120);
    const nama = w.Importer.games.map(g => g.white);
    ok(nama.length === 10, 'tetap 10 permainan (batas N)', nama.length);
    ok(nama[0] === 'des12', 'permainan paling baru ada di urutan pertama', nama[0]);
    ok(nama.slice(0, 3).join(',') === 'des12,des11,des10', 'tiga permainan bulan terbaru tidak terbuang', nama.slice(0, 3).join(','));
    ok(nama[3] === 'nov20', 'sisanya diambil dari bulan sebelumnya, juga terbaru dulu', nama[3]);
    ok(!nama.includes('nov13'), 'bulan lama tidak mendesak keluar yang terbaru', nama.join(','));
    const ts = w.Importer.games.map(g => g.ts);
    ok(ts.every((v, i) => i === 0 || ts[i - 1] >= v), 'daftar benar-benar menurun menurut end_time', ts.join(','));
    ok(!/games\/2026\/10/.test(w.__fetch.calls.join(' ')), 'bulan ketiga tidak diambil karena sudah cukup', w.__fetch.calls.length);
  }

  done('all import checks passed');
})();
