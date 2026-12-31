'use strict';
/* Mesin catatan coach (Maou): perpustakaan aturan, kebenaran kondisi,
   KEKONKRETAN (catatan harus menyebut bidak/petak/angka, bukan kalimat umum),
   transliterasi narasi suara, keragaman, dan integrasi di panel coach. */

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
  let maxNotes = 0, minNotes = 99, badText = [];
  let konkret = 0, totalCatatan = 0, contohUmum = [];
  for (let i = 0; i < game.moves.length; i++) {
    const r = lib.notes(ctxFor(i));
    const items = [...r.html.matchAll(/<li class="maouNote" data-note="([^"]+)" data-cat="([^"]+)"><span class="maouNoteCat">([^<]+)<\/span>([\s\S]*?)<\/li>/g)];
    if (!items.length) badText.push('langkah ' + i);
    maxNotes = Math.max(maxNotes, items.length);
    minNotes = Math.min(minNotes, items.length || 0);
    for (const [, id, catId, chip, text] of items) {
      seenIds.set(id, (seenIds.get(id) || 0) + 1);
      totalCatatan++;
      const polos = text.replace(/<[^>]+>/g, '');
      const adaPetak = /\b[a-h][1-8]\b/.test(polos);
      const adaBidak = /\b(pion|kuda|gajah|benteng|menteri|raja)\b/.test(polos);
      const adaAngka = /\d/.test(polos);
      if (adaPetak || adaBidak || adaAngka) konkret++; else contohUmum.push(id);
      if (!chip.trim()) badText.push('chip kosong ' + id);
    }
    const again = lib.notes(ctxFor(i));
    if (again.html !== r.html) badText.push('tidak deterministik pada langkah ' + i);
  }
  ok(maxNotes >= 3, 'setiap langkah menghasilkan banyak catatan (maks ' + maxNotes + ')', maxNotes);
  ok(maxNotes <= 12, 'jumlah catatan tetap terbaca (<= 12)', maxNotes);
  ok(minNotes >= 3, 'tidak ada langkah yang kehabisan catatan', minNotes);
  ok(badText.length === 0, 'teks catatan selalu ada dan deterministik', badText.slice(0, 3));
  /* Kebijakan baru: catatan harus konkret — bidak, petak, atau angka. Kalimat
     umum yang bisa ditempel di posisi mana pun justru yang tidak berguna. */
  ok(konkret / totalCatatan >= 0.85, 'mayoritas catatan menyebut bidak/petak/angka (' + konkret + '/' + totalCatatan + ')',
    [...new Set(contohUmum)].slice(0, 6));

  /* ---------- 5. keragaman ---------- */
  ok(seenIds.size >= 40, 'banyak aturan benar-benar terpakai dalam satu permainan (>= 40)', seenIds.size);
  const tanpaRingkas = new Map([...seenIds].filter(([id]) => id !== 'ringkas'));
  const dominant = Math.max(...tanpaRingkas.values());
  const top = [...tanpaRingkas.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3);
  ok(dominant / game.moves.length < 0.6, 'tidak ada satu catatan yang mendominasi', (dominant / game.moves.length).toFixed(2) + ' ' + JSON.stringify(top));

  /* ---------- 6. tidak mengulang topik yang sama ---------- */
  const mid = ctxFor(30);
  const midHtml = lib.notes(mid).html;
  const dupes = ['raja-enemy-center', 'taktik-king-home'].filter(id => midHtml.includes('data-note="' + id + '"'));
  ok(dupes.length <= 1, 'catatan bertopik sama tidak muncul bersamaan', dupes);
  const metaIds = ['nilai-caveat', 'teknik-tempo', 'teknik-last-move', 'teknik-worst-piece']
    .filter(id => midHtml.includes('data-note="' + id + '"'));
  ok(metaIds.length <= 1, 'nasihat umum dibatasi satu per langkah', metaIds);

  /* ---------- 6b. transliterasi suara: petak & angka jadi kata ---------- */
  ok(/ce lima/.test(lib.bicara('kuda c5')), 'petak dibaca sebagai huruf dan angka', lib.bicara('kuda c5'));
  ok(/nol koma empat/.test(lib.bicara('0,4 pion')), 'angka desimal dibaca sebagai kata', lib.bicara('0,4 pion'));
  ok(!/\d/.test(lib.bicara('benteng e8 dan 12 langkah')), 'tidak ada digit tersisa di narasi suara', lib.bicara('benteng e8 dan 12 langkah'));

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

  /* ---------- 8c. lapisan baru: perubahan, ancaman, banding, peta ---------- */
  const idsOf = html => [...html.matchAll(/data-note="([^"]+)"/g)].map(m => m[1]);
  const call = (a, b, m, extra) => lib.notes({ m, a, b, lb: 1, theory: false, ...(extra || {}) });

  /* ---------- 6c. catatan pembanding menjelaskan langkah mesin ---------- */
  {
    const cmpWhy = call(
      { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', cp: 0, best: 'f1b5' },
      { fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3' },
      { color: 'w', from: 'f1', to: 'e2', piece: 'b', san: 'Be2' },
      { lb: 4 });
    const ids = idsOf(cmpWhy.html);
    ok(ids.includes('why-best'), 'langkah kurang akurat dijelaskan sebabnya', ids);
    ok(/gajah dari f1 ke b5/.test(cmpWhy.html), 'langkah mesin disebut bidak dan petaknya', cmpWhy.html.match(/Mesin memilih[^<]*/));
    ok(/kebaikan|kebebasan|bidak terikat|penempatan|keamanan/.test(cmpWhy.html) || /karena/.test(cmpWhy.html), 'alasan ciri ikut disebut');
    ok(lib.bicara(cmpWhy.html.replace(/<[^>]+>/g, ' ')).indexOf('f1') < 0, 'narasi suara tidak memuat petak mentah');
  }


  /* ringkasan selalu menutup panel, terpisah dari daftar catatan */
  const ringkasLast = [], ringkasLong = [];
  for (let i = 0; i < game.moves.length; i++) {
    const html = lib.notes(ctxFor(i)).html;
    const sum = (html.match(/<p class="maouSum">([^<]*)<\/p>/) || [])[1] || '';
    if (!/^Ringkasnya: .+/.test(sum)) ringkasLast.push(i);
    if (sum.length > 80) ringkasLong.push(sum);
    if (idsOf(html).includes('ringkas')) ringkasLast.push('li:' + i);
    if (ringkasLast.length > 3) break;
  }
  ok(ringkasLast.length === 0, 'setiap langkah ditutup satu kalimat ringkasan', ringkasLast);
  ok(ringkasLong.length === 0, 'ringkasan tetap satu tarikan napas', ringkasLong.slice(0, 3));

  /* catatan harus pendek: judul singkat, penjelas satu baris */
  const noHead = [], longHead = [], longRest = [];
  for (let i = 0; i < game.moves.length; i++) {
    const html = lib.notes(ctxFor(i)).html;
    const re = /<span class="maouNoteHead">([^<]*)<\/span>(?:<span class="maouNoteRest">([^<]*)<\/span>)?/g;
    for (const m of html.matchAll(re)) {
      const head = m[1] || '', rest = m[2] || '';
      if (!head.trim()) noHead.push(i);
      if (head.length > 70) longHead.push(head);
      if (rest.length > 90) longRest.push(rest);
    }
  }
  ok(noHead.length === 0, 'setiap catatan punya judul yang bisa berdiri sendiri', noHead.slice(0, 3));
  ok(longHead.length === 0, 'judul catatan pendek', longHead.slice(0, 3));
  ok(longRest.length === 0, 'penjelas catatan tidak lebih dari satu baris', longRest.slice(0, 3));

  /* apa yang berubah: membuka garis */
  /* pion menangkap ke samping: garis yang ditinggalkannya menjadi terbuka */
  const openAfter = call(
    { fen: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 30', cp: 0, best: 'e4d5' },
    { fen: '4k3/8/8/3P4/8/8/8/4K3 b - - 0 30' },
    { color: 'w', from: 'e4', to: 'd5', piece: 'p', captured: 'p', flags: 'c' });
  ok(idsOf(openAfter.html).includes('now-open-file'), 'pion yang membuka garis dilaporkan', idsOf(openAfter.html));

  /* apa yang berubah: pion bebas lahir */
  /* menangkap blokader terakhir membuat pion menjadi bebas */
  const passedAfter = call(
    { fen: '4k3/8/3p4/4P3/8/8/8/4K3 w - - 0 30', cp: 0, best: 'e5d6' },
    { fen: '4k3/8/3P4/8/8/8/8/4K3 b - - 0 30' },
    { color: 'w', from: 'e5', to: 'd6', piece: 'p', captured: 'p', flags: 'c' });
  ok(idsOf(passedAfter.html).includes('now-passed'), 'pion bebas baru dilaporkan', idsOf(passedAfter.html));

  /* ancaman lawan: bidak longgar */
  const threatCtx = call(
    { fen: '4k3/8/8/8/8/1N6/2r5/4K3 w - - 0 30', cp: 0, best: 'b3c1' },
    { fen: '4k3/8/8/8/8/8/2r5/2N1K3 b - - 1 30' },
    { color: 'w', from: 'b3', to: 'c1', piece: 'n' });
  ok(idsOf(threatCtx.html).includes('anc-capture'), 'tangkapan gratis lawan terdeteksi', idsOf(threatCtx.html));
  ok(/kuda Anda/.test(threatCtx.html), 'ancaman menyebut bidak yang terancam');
  const tf = lib.facts('4k3/8/8/8/8/8/2r5/2N1K3 b - - 1 30');
  ok(tf.threat && tf.threat.kind === 'capture', 'pemindai ancaman melaporkan tangkapan', tf.threat && tf.threat.kind);

  /* ancaman skakmat */
  const mateThreat = call(
    { fen: '6k1/5ppp/8/8/8/1N6/5PPP/r5K1 w - - 0 30', cp: 0, best: 'b3d4' },
    { fen: '6k1/5ppp/8/8/3N4/8/5PPP/r5K1 b - - 1 30' },
    { color: 'w', from: 'b3', to: 'd4', piece: 'n' });
  ok(idsOf(mateThreat.html).includes('anc-mate'), 'ancaman skakmat lawan diumumkan lebih dulu', idsOf(mateThreat.html));

  /* banding dengan langkah mesin */
  const cmp = call(
    { fen: '4k3/8/8/3p4/4B3/8/8/4K3 w - - 0 30', cp: 0, best: 'e4d5' },
    { fen: '4k3/8/8/3p4/8/5B2/8/4K3 b - - 1 30' },
    { color: 'w', from: 'e4', to: 'f3', piece: 'b' },
    { lb: 3 });
  ok(idsOf(cmp.html).includes('band-miss-capture'), 'perbandingan menyebut tangkapan yang dilewatkan', idsOf(cmp.html));
  ok(/Mesin menangkap lebih dulu/.test(cmp.html), 'perbandingan menjelaskan isi langkah mesin');

  /* peta: lubang pion di dekat raja */
  const holeFacts = lib.facts('6k1/8/8/8/8/5P2/6P1/6K1 w - - 0 30');
  ok(Array.isArray(holeFacts.holes), 'peta lubang tersedia sebagai data', holeFacts.holes && holeFacts.holes.length);

  /* tekanan ke raja terhitung */
  const press = lib.facts('6k1/8/8/8/8/8/r4q2/6K1 w - - 0 30');
  ok(press.kingAttackers >= 2, 'jumlah penyerang raja terhitung', press.kingAttackers);

  /* ---------- 8d. pencari taktik: coach MENEMUKAN, bukan cuma menilai ----------
     Garpu kuda e4-f6 (raja g8 + menteri d7) harus ditemukan sebelum langkah
     dimainkan; kalau taktik seperti itu tapi bidaknya langsung dimakan, catatan
     harus tetap diam. */
  const garpuA = '6k1/3q4/8/8/4N3/8/8/4K3 w - - 0 30';
  const garpuDipakai = call({ fen: garpuA, cp: 0, best: 'e4f6' },
    { fen: '6k1/3q4/5N2/8/8/8/8/4K3 b - - 1 30' },
    { color: 'w', from: 'e4', to: 'f6', piece: 'n' });
  const polos = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  ok(/Langkah ini memakai garpu\. Kuda ke f6 menyerang raja g8 dan menteri d7/.test(polos(garpuDipakai.html)),
    'taktik yang dimainkan disebut bidak dan kedua sasarannya',
    polos(garpuDipakai.html).match(/Langkah ini memakai[^.]*/));
  const garpuTerlewat = call({ fen: garpuA, cp: 0, best: 'e4f6' },
    { fen: '6k1/3q4/8/8/8/4N3/8/4K3 b - - 1 30' },
    { color: 'w', from: 'e4', to: 'e3', piece: 'n' });
  ok(/Sebelum langkah ini ada garpu/.test(garpuTerlewat.html), 'taktik yang terlewat tetap dilaporkan sebagai peluang',
    garpuTerlewat.html.match(/Sebelum langkah ini[^<]*/));

  /* garpu palsu: Nc7+ menyerang raja e8 dan benteng a8, tetapi c7 dijaga
     menteri d8. Hitungan pertukaran menolaknya, jadi tidak ada catatan taktik. */
  const palsu = call({ fen: 'r2qk3/8/8/3N4/8/8/8/4K3 w - - 0 30', cp: 0, best: 'd5c7' },
    { fen: 'r2qk3/2N5/8/8/8/8/8/4K3 b - - 1 30' },
    { color: 'w', from: 'd5', to: 'c7', piece: 'n' });
  ok(!idsOf(palsu.html).includes('taktik-tersedia'), 'taktik yang membuang bidak tidak dilaporkan',
    idsOf(palsu.html));

  /* garpu gugur kalau sasarannya bisa memakan penyerang yang tidak dijaga:
     Bxf6 (dari Bg5) memang menyerang gajah g7 dan menteri d8, tetapi gajah g7
     sendiri yang memakan gajah f6 — dua ancaman dijawab satu langkah. */
  const gugur = call({ fen: 'r2qr1k1/1b3pb1/p2p1npp/1pnPp1B1/4P3/1P3NNP/P1B2PP1/R2QR1K1 w - - 0 20',
      cp: 0, best: 'g5f6' },
    { fen: 'r2qr1k1/1b3p2/p2p1bpp/1pnPp3/4P3/1P3NNP/P1B2PP1/R2QR1K1 b - - 0 20' },
    { color: 'w', from: 'g5', to: 'f6', piece: 'b', captured: 'n' });
  ok(!idsOf(gugur.html).includes('taktik-tersedia'), 'garpu yang bisa dijawab satu tangkapan tidak dilaporkan',
    idsOf(gugur.html));
  ok(!/Langkah ini memakai garpu[.:]/.test(polos(gugur.html)), 'tidak ada klaim garpu dari pencari taktik',
    polos(gugur.html).match(/Langkah ini memakai[^.]*/));

  /* skak baris belakang di baris kosong (tanpa pion pengunci) bukan taktik */
  const kosong = call({ fen: '4k3/2r5/8/3q4/1N6/8/8/4K3 w - - 0 30', cp: 0, best: 'b4d5' },
    { fen: '4k3/2r5/8/3q4/1N6/8/8/4K3 b - - 1 30' },
    { color: 'w', from: 'a1', to: 'a2', piece: 'r' });
  ok(!/baris belakang/.test(kosong.html), 'skak di baris belakang yang tidak terkunci tidak disebut taktik',
    kosong.html.match(/[^.]*baris belakang[^.]*/));

  /* ancaman taktik lawan: kuda e4-c3 garpu menteri d5 + benteng a4 */
  const lawanTaktik = call({ fen: '4k3/8/8/3Q4/R3n3/8/8/4K3 w - - 0 30', cp: 0, best: 'e1f1' },
    { fen: '4k3/8/8/3Q4/R3n3/8/8/5K2 b - - 1 30' },
    { color: 'w', from: 'e1', to: 'f1', piece: 'k' });
  ok(/Lawan bisa memainkan garpu\. Kuda ke c3 menyerang menteri d5 dan benteng a4/.test(polos(lawanTaktik.html)),
    'taktik lawan diumumkan sebelum terjadi',
    polos(lawanTaktik.html).match(/Lawan bisa memainkan[^.]*/));

  /* tempo: bidak sama dua kali */
  const tempoCtx = lib.notes({
    m: { color: 'w', from: 'f3', to: 'g5', piece: 'n', san: 'Ng5' },
    pm: { color: 'w', from: 'g1', to: 'f3', piece: 'n', san: 'Nf3' },
    a: { fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 2 3', cp: 0, best: 'f3g5' },
    b: { fen: 'rnbqkbnr/pppp1ppp/8/4p1N1/8/8/PPPPPPPP/RNBQKB1R b KQkq - 3 3' }, lb: 2 });
  ok(/data-note="now-tempo"/.test(tempoCtx.html), 'tempo terbuang karena bidak sama melangkah dua kali', tempoCtx.html.slice(0, 60));
  const beda = lib.notes({
    m: { color: 'w', from: 'f3', to: 'g5', piece: 'n', san: 'Ng5' },
    pm: { color: 'b', from: 'g8', to: 'f6', piece: 'n', san: 'Nf6' },
    a: { fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 2 3', cp: 0, best: 'f3g5' },
    b: { fen: 'rnbqkb1r/pppp1ppp/5n2/4p1N1/8/8/PPPPPPPP/RNBQKB1R b KQkq - 3 3' }, lb: 2 });
  ok(!/data-note="now-tempo"/.test(beda.html), 'tempo tidak dituduh saat bidaknya milik pihak berbeda');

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
