'use strict';
/* Mesin catatan coach (Maou): perpustakaan aturan, kebenaran kondisi, keamanan
   bahasa (tanpa angka/SAN), keragaman, dan integrasi di panel coach. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();
const { Chess } = H;

/* ---------- 1. perpustakaan ---------- */
const w = H.makeDom({});
setTimeout(() => {
  const lib = w.CoachLib;
  ok(!!lib, 'CoachLib tersedia dari index.html');
  const cat = lib.catalog;
  ok(cat.length >= 80, 'perpustakaan catatan besar (>= 80 aturan)', cat.length);
  ok(new Set(cat.map(n => n.id)).size === cat.length, 'tidak ada id ganda');
  const cats = new Set(cat.map(n => n.cat));
  ok(cats.size >= 9, 'jumlah kategori beragam (>= 9)', [...cats].join(','));
  ok(cat.every(n => n.weight >= 1 && n.weight <= 5), 'bobot setiap catatan 1..5');

  /* ---------- 2. pembaca posisi ---------- */
  const F = {
    start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    doubled: '4k3/8/8/8/8/2P5/2P2P1P/4K3 w - - 0 20',
    passed: '4k3/8/8/3P4/8/8/8/4K3 w - - 0 40',
    castled: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 30',
    hanging: '4k3/8/8/8/8/8/2r5/2N1K3 w - - 0 30'
  };
  const f0 = lib.facts(F.start);
  ok(f0 && f0.phase === 'opening', 'fase awal terdeteksi sebagai pembukaan', f0 && f0.phase);
  ok(f0.undeveloped === 4, 'empat bidak ringan belum keluar di posisi awal', f0.undeveloped);
  ok(f0.open.length === 0, 'tidak ada garis terbuka di posisi awal');
  const fd = lib.facts(F.doubled);
  ok(fd.doubled === 1, 'pion berganda terdeteksi', fd.doubled);
  const fp = lib.facts(F.passed);
  ok(fp.passed.length === 1, 'pion bebas terdeteksi', fp.passed.length);
  ok(fp.phase === 'endgame', 'fase akhir permainan terdeteksi', fp.phase);
  const fc = lib.facts(F.castled);
  ok(fc.castled === 'short', 'rokade raja terdeteksi', fc.castled);
  ok(fc.shield === 3, 'perisai pion di depan raja dihitung', fc.shield);
  const fh = lib.facts(F.hanging);
  ok(fh.hanging.length >= 1, 'bidak yang tidak sepadan penjagaannya terdeteksi', fh.hanging);

  /* ---------- 3. menyusun permainan nyata untuk uji keluaran ---------- */
  const PGN = `[Event "Uji"]\n[White "Putih"]\n[Black "Hitam"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6
8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 Bb7 12. Bc2 Re8 13. Nf1 Bf8 14. Ng3 g6
15. b3 Bg7 16. d5 c6 17. c4 cxd5 18. cxd5 Nc5 19. Bg5 h6 20. Be3 Nfd7 1/2-1/2`;
  function buildGame(pgn) {
    const c = new Chess();
    c.load_pgn(pgn, { sloppy: true });
    const hist = c.history({ verbose: true });
    const probe = new Chess();
    const positions = [];
    const mat = fen => [...fen.split(' ')[0]].reduce((s, t) => {
      const v = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }[t.toLowerCase()] || 0;
      return s + (t === t.toUpperCase() ? v : -v);
    }, 0);
    const push = () => positions.push({ fen: probe.fen(), turn: probe.turn(), num: +probe.fen().split(' ')[5],
      mat: mat(probe.fen()), draw: probe.in_draw(), mate: probe.in_checkmate() });
    push();
    for (const mv of hist) { probe.move(mv); push(); }
    return { moves: hist, positions };
  }
  const game = buildGame(PGN);
  ok(game.moves.length === 40, 'permainan uji terbaca lengkap', game.moves.length);

  /* setiap langkah: beri nilai & label sederhana supaya engine tetap jalan */
  const uciList = game.moves.map(m => m.from + m.to + (m.promotion || ''));
  game.positions.forEach((p, i) => { p.cp = i * 7 - 120; p.best = uciList[i] || 'e2e4'; p.pv = [p.best]; });
  const LABELS = [0, 1, 2, 3, 4, 5];
  game.moves.forEach((m, i) => {
    m.label = LABELS[i % 6];
    m.acc = 90 - (i % 6) * 9;
    m.loss = (i % 6) * 3;
  });

  const ctxFor = i => ({ m: game.moves[i], a: game.positions[i], b: game.positions[i + 1], lb: game.moves[i].label, theory: false });

  /* ---------- 4. keluaran: bahasa aman, tidak kosong, deterministik ---------- */
  const seenIds = new Map();
  let maxNotes = 0, minNotes = 99, badText = [], badDigits = [], unsafe = [];
  for (let i = 0; i < game.moves.length; i++) {
    const r = lib.notes(ctxFor(i));
    const items = [...r.html.matchAll(/<li class="maouNote" data-note="([^"]+)" data-cat="([^"]+)"><span class="maouNoteCat">([^<]+)<\/span>([\s\S]*?)<\/li>/g)];
    if (!items.length) badText.push('langkah ' + i);
    maxNotes = Math.max(maxNotes, items.length);
    minNotes = Math.min(minNotes, items.length || 0);
    for (const [, id, catId, chip, text] of items) {
      seenIds.set(id, (seenIds.get(id) || 0) + 1);
      if (/[0-9]/.test(text)) badDigits.push(id + ': ' + text.slice(0, 40));
      if (/[a-h][1-8]/.test(text)) unsafe.push(id + ': ' + text.slice(0, 40));
      if (!chip.trim()) badText.push('chip kosong ' + id);
    }
    const again = lib.notes(ctxFor(i));
    if (again.html !== r.html) badText.push('tidak deterministik pada langkah ' + i);
  }
  ok(maxNotes >= 3, 'setiap langkah menghasilkan banyak catatan (maks ' + maxNotes + ')', maxNotes);
  ok(maxNotes <= 12, 'jumlah catatan tetap terbaca (<= 12)', maxNotes);
  ok(minNotes >= 3, 'tidak ada langkah yang kehabisan catatan', minNotes);
  ok(badText.length === 0, 'teks catatan selalu ada dan deterministik', badText.slice(0, 3));
  ok(badDigits.length === 0, 'tidak ada angka di dalam catatan (aman dibacakan)', badDigits.slice(0, 3));
  ok(unsafe.length === 0, 'tidak ada notasi petak/SAN di dalam catatan', unsafe.slice(0, 3));

  /* ---------- 5. keragaman ---------- */
  ok(seenIds.size >= 25, 'banyak aturan benar-benar terpakai dalam satu permainan (>= 25)', seenIds.size);
  const dominant = Math.max(...seenIds.values());
  const top = [...seenIds.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3);
  ok(dominant / game.moves.length < 0.6, 'tidak ada satu catatan yang mendominasi', (dominant / game.moves.length).toFixed(2) + ' ' + JSON.stringify(top));

  /* ---------- 6. tidak mengulang topik yang sama ---------- */
  const mid = ctxFor(30);
  const midHtml = lib.notes(mid).html;
  const dupes = ['raja-enemy-center', 'taktik-king-home'].filter(id => midHtml.includes('data-note="' + id + '"'));
  ok(dupes.length <= 1, 'catatan bertopik sama tidak muncul bersamaan', dupes);
  const metaIds = ['nilai-caveat', 'teknik-tempo', 'teknik-last-move', 'teknik-worst-piece']
    .filter(id => midHtml.includes('data-note="' + id + '"'));
  ok(metaIds.length <= 1, 'nasihat umum dibatasi satu per langkah', metaIds);

  /* ---------- 7. suara tetap pendek & aman ---------- */
  let maxSay = 0, sayBad = [];
  for (let i = 0; i < game.moves.length; i++) {
    const say = lib.notes(ctxFor(i)).say;
    if (say.length > 1) sayBad.push('terlalu banyak kalimat pada langkah ' + i);
    for (const s of say) {
      maxSay = Math.max(maxSay, s.length);
      if (/[0-9]/.test(s) || /[a-h][1-8]/.test(s)) sayBad.push(s.slice(0, 40));
    }
  }
  ok(sayBad.length === 0, 'narasi suara bersih dari angka dan notasi', sayBad.slice(0, 3));
  ok(maxSay <= 220, 'satu kalimat suara tetap pendek', maxSay);

  /* ---------- 8. buku pembukaan memberi catatan lebih sedikit ---------- */
  const theoryNotes = [...lib.notes({ ...ctxFor(2), theory: true }).html.matchAll(/data-note=/g)].length;
  ok(theoryNotes <= 4, 'langkah teori dibatasi catatannya', theoryNotes);

  /* ---------- 8b. akhir permainan: menutup, bukan merencanakan ---------- */
  const mateHtml = lib.notes({ m: { color: 'w', from: 'a1', to: 'a8' },
    a: { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', cp: 0, best: 'a1a8' },
    b: { fen: 'R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1' }, lb: 1 }).html;
  ok(/data-note="taktik-mate"/.test(mateHtml), 'skakmat dibahas sebagai penutup', mateHtml.slice(0, 80));
  ok(!/data-cat="(materi|rencana)"/.test(mateHtml), 'tidak bicara materi/rencana setelah permainan usai');
  ok((mateHtml.match(/class="maouNote"/g) || []).length <= 4, 'catatan setelah skakmat tetap singkat');

  const promoHtml = lib.notes({ m: { color: 'w', from: 'b7', to: 'b8', promotion: 'q' },
    a: { fen: '8/1P2k3/8/8/8/8/8/4K3 w - - 0 1', cp: 0, best: 'b7b8q' },
    b: { fen: '1Q2k3/8/8/8/8/8/8/4K3 b - - 0 1' }, lb: 1 }).html;
  ok(/data-note="taktik-promo"/.test(promoHtml), 'promosi disebut sebagai kejadian yang sudah terjadi');
  ok(/Pion itu baru saja menjadi bidak baru/.test(promoHtml), 'teks promosi memakai kalimat selesai', promoHtml.slice(0, 60));

  /* ---------- 9. integrasi di panel coach ---------- */
  const w2 = H.makeDom({});
  w2.eval(`positions=${JSON.stringify(game.positions)};moves=${JSON.stringify(game.moves)};current=30;`);
  w2.coach();
  const box = w2.document.getElementById('coach');
  const notesEl = box.querySelector('.maouNotes');
  ok(!!notesEl, 'panel coach menampilkan blok catatan');
  ok(notesEl && notesEl.getAttribute('aria-live') === 'off', 'blok catatan tidak dibacakan berulang (aria-live off)');
  const visible = [...notesEl.querySelectorAll('ul:not([hidden]) .maouNote')].length;
  ok(visible >= 3 && visible <= 6, 'catatan tampil ringkas di layar (3..6)', visible);
  const title = notesEl.querySelector('.maouNotesTitle').textContent;
  ok(/Catatan Maou/.test(title), 'judul blok jelas', title);
  const more = notesEl.querySelector('#moreNotes');
  if (more) {
    const hiddenCount = notesEl.querySelectorAll('#maouMore .maouNote').length;
    ok(hiddenCount > 0, 'ada catatan tambahan yang bisa dibuka', hiddenCount);
    ok(new RegExp('Lihat ' + hiddenCount + ' catatan lain').test(more.textContent), 'tombol menyebut jumlahnya', more.textContent.trim());
    more.click();
    ok(notesEl.querySelectorAll('.maouNote').length === visible + hiddenCount, 'klik membuka semua catatan');
    ok(!notesEl.querySelector('#moreNotes'), 'tombol hilang setelah dibuka');
  } else {
    ok(visible <= 6, 'tanpa tombol bila catatan sudah sedikit');
  }

  /* ---------- 10. kinerja ---------- */
  const t0 = Date.now();
  for (let i = 0; i < 60; i++) lib.notes(ctxFor(i % game.moves.length));
  const ms = Date.now() - t0;
  ok(ms < 2500, 'cukup cepat untuk navigasi langkah (' + ms + ' ms untuk 60 posisi)');

  done('all coach checks passed');
}, 30);
