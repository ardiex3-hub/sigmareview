'use strict';
/* Tema terang/gelap: pilihan pengguna disimpan (dulu hilang setiap muat ulang),
   tidak ditimpa perubahan mode sistem, warna bilah peramban (theme-color) ikut,
   dan skrip di <head> membaca simpanan itu supaya tidak berkedip. */

const fs = require('fs');
const path = require('path');
const H = require('./lib/harness');
const { ok, done } = H.reporter();

const w = H.makeDom({});
const doc = w.document;
const $ = id => doc.getElementById(id);
const html = doc.documentElement;
const gelap = () => html.classList.contains('dark');

(async () => {
  /* ---------- keadaan awal ---------- */
  ok(!gelap(), 'mulai terang karena stub sistem melaporkan mode terang');
  const btn = $('theme');
  ok(!!btn, 'ada tombol #theme');
  ok(btn.getAttribute('aria-label') === 'Ganti tema', 'tombol punya label', btn.getAttribute('aria-label'));
  ok(btn.getAttribute('aria-pressed') === 'false', 'aria-pressed=false saat tema terang', btn.getAttribute('aria-pressed'));
  ok(w.localStorage.getItem('caturlab.theme') === null, 'belum ada pilihan tersimpan');

  /* ---------- pilih gelap: tersimpan ---------- */
  btn.click();
  ok(gelap(), 'klik mengubah tema ke gelap');
  ok(btn.getAttribute('aria-pressed') === 'true', 'aria-pressed=true saat gelap', btn.getAttribute('aria-pressed'));
  ok(w.localStorage.getItem('caturlab.theme') === 'dark', 'pilihan gelap disimpan', w.localStorage.getItem('caturlab.theme'));
  ok(btn.querySelector('svg.icon'), 'ikon tombol ikut berganti');

  const metas = [...doc.querySelectorAll('meta[name="theme-color"]')];
  ok(metas.length === 2, 'dua meta theme-color tetap ada', metas.length);
  ok(metas.every(m => !m.hasAttribute('media')), 'saat tema dipaksa, media dilepas agar warna chrome ikut tema', metas.map(m => m.getAttribute('media')).join(','));
  ok(metas.every(m => m.content === '#101c1c'), 'semua meta memakai warna gelap', metas.map(m => m.content).join(','));

  /* ---------- mode sistem berubah tidak boleh menimpa pilihan ---------- */
  w.eval('media.onchange({matches:false})');
  ok(gelap(), 'pilihan gelap bertahan walau sistem berubah ke terang');
  w.eval('media.onchange({matches:true})');
  ok(gelap(), 'sistem gelap pun tidak mengubah pilihan yang sudah ada');

  /* ---------- balik ke terang: juga tersimpan ---------- */
  btn.click();
  ok(!gelap(), 'klik lagi kembali ke terang');
  ok(w.localStorage.getItem('caturlab.theme') === 'light', 'pilihan terang disimpan', w.localStorage.getItem('caturlab.theme'));
  ok(metas.every(m => m.content === '#f6f9f8'), 'warna terang dipakai semua meta', metas.map(m => m.content).join(','));
  w.eval('media.onchange({matches:true})');
  ok(!gelap(), 'pilihan terang bertahan saat sistem gelap');

  /* ---------- tanpa pilihan pengguna: ikut sistem ---------- */
  const w2 = H.makeDom({});
  const metas2 = [...w2.document.querySelectorAll('meta[name="theme-color"]')];
  ok(w2.localStorage.getItem('caturlab.theme') === null, 'jendela baru tidak mewarisi pilihan jendela lain');
  ok(!w2.document.documentElement.classList.contains('dark'), 'tanpa pilihan, tema ikut sistem (terang)');
  ok(metas2.every(m => m.hasAttribute('media')), 'tanpa pilihan, meta tetap terikat prefers-color-scheme', metas2.map(m => m.getAttribute('media')).join(','));
  w2.eval('media.onchange({matches:true})');
  ok(w2.document.documentElement.classList.contains('dark'), 'mode sistem gelap diikuti bila pengguna belum memilih');
  ok(w2.document.documentElement === w2.document.querySelector('html'), 'kelas dipasang di <html>');

  /* ---------- skrip <head> membaca simpanan sebelum melukis ---------- */
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const head = src.slice(0, src.indexOf('</head>'));
  ok(/localStorage\.getItem\('caturlab\.theme'\)/.test(head), 'skrip <head> membaca caturlab.theme');
  ok(/temaAwal[\s\S]{0,200}classList\.toggle\('dark'/.test(head), 'tema dipasang sebelum halaman dilukis (tanpa kedip)', head.slice(head.indexOf('temaAwal')).slice(0, 80));
  ok(/const media=matchMedia/.test(head), 'media tetap tersedia sebagai sumber mode sistem');
  ok(!/^\s*const media=matchMedia\('\(prefers-color-scheme:dark\)'\);document/.test(head), 'pemasangan tema tidak lagi buta terhadap simpanan');

  done('all theme checks passed');
})();
