#!/usr/bin/env node
'use strict';
/* Menjalankan semua tes berurutan. Tanpa framework: tiap tes adalah skrip yang
   keluar dengan kode 1 kalau ada pemeriksaan yang gagal.

   node tests/run.js            -> semua
   node tests/run.js book live  -> hanya yang namanya cocok */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const dir = __dirname;
const only = process.argv.slice(2);
const files = fs.readdirSync(dir)
  .filter(f => f.endsWith('.test.js'))
  .filter(f => !only.length || only.some(o => f.includes(o)))
  .sort();

let failed = [];
const summary = [];

for (const file of files) {
  const started = Date.now();
  process.stdout.write(`\n=== ${file} ===\n`);
  const r = spawnSync(process.execPath, [path.join(dir, file)], { stdio: 'inherit' });
  const ms = Date.now() - started;
  const ok = r.status === 0;
  if (!ok) failed.push(file);
  summary.push({ file, ok, ms });
}

console.log('\n' + '─'.repeat(52));
for (const s of summary) console.log(`${s.ok ? 'LULUS' : 'GAGAL'}  ${s.file.padEnd(28)} ${s.ms} ms`);
console.log('─'.repeat(52));
console.log(failed.length ? `${failed.length} berkas tes gagal` : `semua ${summary.length} berkas tes lulus`);
process.exit(failed.length ? 1 : 0);
