'use strict';
/* Maskot Maou: berkas asetnya, penempatan di panel coach, dan layar analisis.
   Aset diperiksa strukturnya (bukan selera) — misalnya tidak boleh ada skrip
   atau rujukan jaringan di dalam SVG. */

const H = require('./lib/harness');
const { ok, done } = H.reporter();
const fs = require('fs');
const path = require('path');

/* ---------- 1. berkas aset ---------- */
const file = path.join(H.ROOT, 'assets', 'maou.svg');
ok(fs.existsSync(file), 'aset maskot ada di assets/maou.svg');
const svg = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
ok(/viewBox="0 0 96 96"/.test(svg), 'viewBox persegi 96x96 (tajam di ukuran apa pun)');
ok(/<title[^>]*>Maou/.test(svg), 'SVG punya judul untuk pembaca layar');
ok(!/<script|onload=|onclick=|javascript:/i.test(svg), 'tidak ada skrip di dalam SVG');
const withoutNs = svg.replace('http://www.w3.org/2000/svg', '');
ok(!/https?:\/\//.test(withoutNs), 'tidak ada rujukan jaringan di dalam SVG');
ok(Buffer.byteLength(svg) < 8192, 'berkas kecil (di bawah 8 KB)', Buffer.byteLength(svg));
for (const ciri of ['#d64f60', '#f8c846', '#f9b8c6', 'url(#maouFur)']) {
  ok(svg.includes(ciri), 'memuat ciri warna ' + ciri);
}
ok((svg.match(/<path/g) || []).length >= 8, 'cukup banyak bentuk (bukan kotak kosong)');

/* ---------- 2. penempatan di halaman ---------- */
const html = H.indexHtml();
ok(/<img class="maouBig" src="\.\/assets\/maou\.svg" alt=""[^>]*>/.test(html), 'layar analisis memuat maskot besar');
ok(/id="progress"[\s\S]{0,200}maouBig/.test(html), 'maskot besar ada di dalam layar progres');
ok(!/maou[^>]*https?:\/\//i.test(html), 'gambar maskot dilayani dari repo sendiri');

const w = H.makeDom({});
setTimeout(() => {
  /* layar progres: gambar dekoratif (alt kosong) karena namanya ada sebagai teks */
  const big = w.document.querySelector('#progress .maouBig');
  ok(!!big, 'elemen maskot besar ada di DOM');
  ok(big && big.getAttribute('alt') === '', 'gambar dekoratif memakai alt kosong');
  ok(big && big.getAttribute('width') === '96' && big.getAttribute('height') === '96', 'ukuran eksplisit mencegah tata letak melompat');
  ok(w.document.getElementById('progress').hidden === true, 'layar progres tetap tersembunyi di beranda');

  /* panel coach: header maskot + nama */
  ok(typeof w.maouHead === 'function', 'helper maouHead tersedia');
  const head = w.maouHead();
  ok(/assets\/maou\.svg/.test(head) && /Maou/.test(head) && /pelatih/.test(head), 'helper mengembalikan avatar + nama', head.slice(0, 80));

  w.coach();
  const coach = w.document.getElementById('coach');
  const av = coach.querySelector('.maouAvatar');
  ok(!!av, 'panel coach menampilkan avatar Maou');
  ok(av && av.getAttribute('src') === './assets/maou.svg', 'sumber avatar benar', av && av.getAttribute('src'));
  ok(av && av.getAttribute('alt') === '', 'avatar dekoratif (nama sudah berupa teks)');
  ok(/Maou/.test(coach.textContent), 'nama Maou tampil di panel coach');
  ok(/pelatih/.test(coach.textContent), 'perannya dijelaskan ("pelatih")');
  ok(!!coach.querySelector('h3'), 'judul langkah tetap ada setelah maskot ditambahkan');

  /* render ulang tidak menumpuk header */
  w.coach();
  ok(coach.querySelectorAll('.maouAvatar').length === 1, 'render ulang tidak menggandakan maskot', coach.querySelectorAll('.maouAvatar').length);

  /* panduan menyebut Maou */
  const help = H.readRel('src/01-ui.js');
  ok(/Maou/.test(help), 'panduan menyebut Maou sebagai pelatih');

  done('all mascot checks passed');
}, 30);
