'use strict';
/* Token desain: docs/design-tokens.json harus persis cerminan assets/app.css,
   karena berkas itu yang diimpor ke Figma (Tokens Studio). Kalau CSS diubah
   tanpa membangun ulang JSON, desain di Figma dan di situs akan berbeda —
   tes ini menangkapnya lebih awal. */

const fs = require('fs');
const path = require('path');
const H = require('./lib/harness');
const { build, serialise } = require('../tools/build-tokens');

const { ok, done } = H.reporter();
const OUT = path.resolve(__dirname, '..', 'docs', 'design-tokens.json');

const { json, lightRaw, darkRaw } = build();
const disk = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';

ok(disk.length > 0, 'docs/design-tokens.json ada');
ok(disk === serialise(json), 'JSON sinkron dengan assets/app.css (jalankan tools/build-tokens.js)', {
  diskBytes: disk.length,
  wantBytes: serialise(json).length
});

const light = json.light.color, dark = json.dark.color;
ok(Object.keys(light).length >= 16, 'warna terang terkumpul', Object.keys(light).length);
ok(Object.keys(dark).length === Object.keys(light).length, 'tema gelap mendefinisikan warna yang sama',
  `${Object.keys(dark).length} vs ${Object.keys(light).length}`);

/* Setiap warna di CSS harus ikut tercatat, dan sebaliknya. */
const cssColors = Object.entries(lightRaw).filter(([, v]) => /^(#[0-9a-f]{3,8}|rgba?\()/i.test(v)).map(([k]) => k.slice(2));
const jsonColors = Object.keys(light);
const missing = cssColors.filter(c => !jsonColors.includes(c));
ok(missing.length === 0, 'tidak ada warna CSS yang hilang dari token', missing);

/* Radius, jarak, dan ukuran teks harus lengkap supaya bisa dipakai di Figma. */
for (const [set, keys, min] of [
  ['radius', Object.keys(json.global.radius), 5],
  ['space', Object.keys(json.global.space), 6],
  ['type', Object.keys(json.light.type), 7],
  ['shadow', Object.keys(json.light.shadow), 4]
]) {
  ok(keys.length >= min, `grup ${set} punya cukup token`, `${keys.length} (min ${min})`);
}
ok(json.global.motion.ease && json.global.motion.dur, 'gerak ikut terdokumentasi');
ok(json.light.shadow.e3 && json.dark.shadow.e3, 'bayangan tersedia di kedua tema');
ok(json.$themes.length === 2, 'dua tema untuk Figma', json.$themes.map(t => t.name));

/* Nilai bayangan harus berupa daftar lapisan, bukan satu bayangan datar. */
ok(String(json.light.shadow.e3.value).split('),').length >= 2, 'elevasi tinggi memakai beberapa lapisan',
  json.light.shadow.e3.value);

done('all design token checks passed');
