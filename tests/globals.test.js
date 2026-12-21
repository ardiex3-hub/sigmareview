'use strict';
/* Penjaga arsitektur.

   Semua berkas src/*.js dimuat sebagai skrip klasik dan berbagi SATU scope global.
   Artinya dua nama yang sama akan saling menimpa tanpa peringatan. Tes ini menolak
   duplikat, dan juga menjaga agar logika tidak kembali menumpuk di index.html. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();

const TOP = /^(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;
const files = H.localScripts();
const owner = new Map();
const dupes = [];
const rows = [];
let total = 0;

for (const rel of files) {
  const src = H.readRel(rel);
  const names = [...src.matchAll(TOP)].map(m => m[1]);
  total += names.length;
  rows.push([rel, names.length]);
  for (const name of names) {
    if (owner.has(name)) dupes.push(`${name}: ${owner.get(name)} vs ${rel}`);
    else owner.set(name, rel);
  }
}

console.log('  Berkas yang dimuat index.html:');
for (const [rel, n] of rows) console.log(`    ${rel.padEnd(26)} ${String(n).padStart(3)} nama top-level`);
console.log(`    ${'TOTAL'.padEnd(26)} ${String(total).padStart(3)} nama`);

ok(files.length >= 8, 'index.html memuat berkas src/*.js terpisah', files.join(', '));
ok(dupes.length === 0, 'tidak ada nama top-level yang bertabrakan', dupes);
ok(total > 100, 'inventaris global terbaca', total);

/* index.html hanya boleh berisi kerangka: skrip inline kecil (tema) dan tanpa CSS. */
const html = H.indexHtml();
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const biggestInline = inline.reduce((a, b) => Math.max(a, b.length), 0);
ok(biggestInline < 2000, 'tidak ada logika besar yang kembali ke index.html', biggestInline + ' byte');
ok(!/<style>[\s\S]{200,}<\/style>/.test(html), 'CSS ada di assets/app.css, bukan inline');
ok(/<link rel="stylesheet" href="\.\/assets\/app\.css">/.test(html), 'index.html menautkan assets/app.css');

/* Setiap berkas src harus diawali komentar yang menjelaskan perannya. */
const undocumented = files.filter(rel => !/^(\/\*|'use strict';?\s*\n\/\*)/.test(H.readRel(rel).trim()));
ok(undocumented.length === 0, 'setiap berkas src diawali komentar peran', undocumented);

done('all architecture checks passed');
