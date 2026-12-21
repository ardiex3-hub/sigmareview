'use strict';
/* Motif taktis: "langkah ini menjelaskan apa?". Dijalankan di dalam halaman supaya
   memakai fungsi yang sama persis dengan aplikasi (tacticalIdea, attackersOf). */
const H = require('./lib/harness');
const w = H.makeDom();

function motifsCheck(){

// [label, fen, from, to, promotion, expected substring]
const NEW = [
  ['double check',        '4k3/3N4/8/1B6/8/8/8/4K3 w - - 0 1',        'd7','f6',null,'Skak ganda'],
  ['discovered check',    '4k3/3N4/8/1B6/8/8/8/4K3 w - - 0 1',        'd7','b6',null,'Skak terbuka'],
  ['back rank',           '5pk1/8/8/8/8/8/8/3R2K1 w - - 0 1',         'd1','d8',null,'Baris belakang'],
  ['passed pawn',         '4k3/8/8/8/8/8/1P6/4K3 w - - 0 1',          'b2','b4',null,'pion bebas'],
  ['rook 7th',            '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',            'a1','a7',null,'baris ketujuh'],
  ['battery',             '4k3/8/8/8/8/8/3Q4/4R1K1 w - - 0 1',        'd2','e2',null,'Baterai'],
  ['pawn storm',          '4k3/8/4p1p1/6PP/5P2/8/8/4K3 w - - 0 1',    'f4','f5',null,'Badai pion'],
  ['isolated pawn',       '4k3/8/2p5/8/8/8/2P5/4K3 w - - 0 1',        'c2','c4',null,'terisolasi'],
  ['doubled pawn',        '4k3/2p5/8/3p4/4P3/8/2PP4/4K3 w - - 0 1',   'e4','d5',null,'bertumpuk'],
  ['knight to the rim',   'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1','g1','h3',null,'tepi papan'],
  ['king not castled',    '4k3/8/8/8/8/8/8/1N2K2R w K - 0 10',        'b1','c3',null,'Raja masih'],
  ['underpromotion',      '8/1P2k3/8/8/8/8/8/4K3 w - - 0 1',          'b7','b8','r','bukan menteri'],
  ['semi-open file',      '4k3/p7/8/8/8/8/8/R3K3 w - - 0 1',          'a1','a5',null,'semi-terbuka'],
];
const OLD = [
  ['fianchetto',          'rnbqkbnr/pppppppp/8/8/8/1P6/P1PPPPPP/RNBQKBNR w KQkq - 1 2','c1','b2',null,'Fianchetto'],
  ['fianchetto prep',     'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1','b2','b3',null,'menyiapkan fianchetto'],
  ['wing attack',         'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1','h2','h4',null,'Serangan sayap'],
  ['breakthrough',        '4k3/8/8/1P6/8/8/8/4K3 w - - 0 1',          'b5','b6',null,'Terobosan pion'],
  ['long diagonal',       '4k3/8/8/8/8/8/8/2B1K3 w - - 0 1',          'c1','a3',null,'diagonal panjang'],
  ['outpost',             '4k3/pp6/8/8/4PN2/8/8/4K3 w - - 0 1',       'f4','d5',null,'pos luar'],
  ['discovered attack',   '3qk3/8/8/8/8/8/3N4/3QK3 w - - 0 1',        'd2','f3',null,'Serangan terbuka'],
  ['skewer',              '4q3/4k3/8/8/8/8/8/4R1K1 w - - 0 1',        'e1','e2',null,'Tusukan'],
  ['open file',           '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',           'a1','a5',null,'lajur terbuka'],
];

function run(set, name){
  let bad = 0;
  console.log('\n== ' + name + ' ==');
  for (const [label, fen, from, to, promo, expect] of set) {
    const c = new Chess(fen);
    const m = c.move({from, to, promotion: promo || undefined});
    if (!m) { console.log('  FAIL ', label, '-> illegal move'); bad++; continue; }
    const idea = tacticalIdea({fen}, m);
    const ok = idea.includes(expect);
    if (!ok) bad++;
    console.log((ok?'  OK   ':'  FAIL '), label.padEnd(20), '->', idea);
  }
  return bad;
}

let bad = run(NEW, '13 motif baru') + run(OLD, '9 motif lama (regresi)');

// negative control: quiet developing move
const c2 = new Chess();
const m2 = c2.move({from:'g1', to:'f3'});
console.log('\n  control (Nf3):', JSON.stringify(tacticalIdea({fen:new Chess().fen()}, m2)));

// no notation / eval leakage anywhere
const all = [...NEW, ...OLD].map(([label,fen,from,to,promo]) => {
  const c = new Chess(fen); const m = c.move({from,to,promotion:promo||undefined});
  return {label, idea: tacticalIdea({fen}, m)};
});
const leaks = all.filter(x => /[+#]|\b\d+\.\s|\d\.\d\d/.test(x.idea) || x.idea.includes('undefined') || x.idea.includes('NaN'));
console.log('  leakage across all templates:', leaks.length ? leaks : 'none');
if (leaks.length) bad++;
/* lanjut: periksa penghitung penyerang */

// direct checks on the attacker counter (pawns must count, sliders must stop at blockers)
function atk(fen, color, expect){
  const c = new Chess(fen);
  const got = attackersOf(c, 'e8', color).sort();
  const ok = JSON.stringify(got) === JSON.stringify(expect.sort());
  console.log((ok?'  OK   ':'  FAIL '), fen.padEnd(28), '->', JSON.stringify(got), ok?'':'(expected '+JSON.stringify(expect)+')');
  return ok ? 0 : 1;
}
console.log('\n== penyerang raja e8 ==');
let bad2 = 0;
bad2 += atk('4k3/3P4/8/8/8/8/8/4K3 w - - 0 1', 'w', ['d7']);              // pawn check
bad2 += atk('4k3/3P4/5N2/8/8/8/8/4K3 w - - 0 1', 'w', ['d7','f6']);      // pawn + knight double check
bad2 += atk('4k3/8/8/8/8/8/8/4RK2 w - - 0 1', 'w', ['e1']);             // rook on the file
bad2 += atk('4k3/4Q3/8/8/8/8/8/4R1K1 w - - 0 1', 'w', ['e7']);          // queen blocks the rook
bad2 += atk('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'w', []);                  // nothing
bad += bad2;

  return bad;
}

const bad = w.eval('(' + motifsCheck.toString() + ')()');
if (w.__errors.length) console.log('  (galat halaman)', w.__errors);
console.log('\n  RESULT:', bad ? bad + ' failing' : 'all motif checks passed');
process.exitCode = bad ? 1 : 0;
