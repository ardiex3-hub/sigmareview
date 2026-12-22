#!/usr/bin/env node
'use strict';
/* Membangun docs/design-tokens.json dari assets/app.css.

   Sumber kebenarannya TETAP CSS: skrip ini hanya membaca blok :root dan
   :root.dark, lalu menuliskannya dalam format Tokens Studio — format yang bisa
   diimpor langsung ke Figma (plugin "Tokens Studio for Figma") sebagai variabel
   warna, radius, jarak, tipografi, dan bayangan. Jadi desain di Figma dan CSS
   di repo tidak bisa berbeda tanpa ketahuan: tests/tokens.test.js membandingkan
   berkas JSON dengan token CSS dan gagal kalau ada selisih.

   node tools/build-tokens.js          -> tulis ulang docs/design-tokens.json
   node tools/build-tokens.js --check  -> keluar 1 bila berkas tidak sinkron
*/

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CSS = path.join(ROOT, 'assets', 'app.css');
const OUT = path.join(ROOT, 'docs', 'design-tokens.json');

/* Ambil isi blok deklarasi pertama untuk selektor tertentu. */
function block(css, selector) {
  const i = css.indexOf(selector);
  if (i < 0) return '';
  const start = css.indexOf('{', i);
  const end = css.indexOf('}', start);
  return css.slice(start + 1, end);
}

function declarations(body) {
  const out = {};
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+)/g)) out[m[1]] = m[2].trim();
  return out;
}

const COLOR = /^(#[0-9a-f]{3,8}|rgba?\()/i;

function tokensOf(raw) {
  const colors = {}, radii = {}, spacing = {}, sizes = {}, motion = {}, shadows = {};
  for (const [k, v] of Object.entries(raw)) {
    const name = k.replace(/^--/, '');
    if (name.startsWith('r-')) radii[name.slice(2)] = v;
    else if (name === 'shadow' || name === 'ring' || /^e\d$/.test(name)) shadows[name] = v;
    else if (/^s\d$/.test(name)) spacing[name.slice(1)] = v;
    else if (/^fs-/.test(name)) sizes[name.slice(3)] = v;
    else if (name === 'ease' || name === 'dur' || name === 'dur-fast') motion[name] = v;
    else if (name === 'font' || name === 'mono') sizes[name] = v;
    else if (COLOR.test(v)) colors[name] = v;
  }
  return { colors, radii, spacing, sizes, motion, shadows };
}

function build() {
  const css = fs.readFileSync(CSS, 'utf8');
  const lightRaw = declarations(block(css, ':root{color-scheme:light'));
  const darkRaw = declarations(block(css, ':root.dark{'));
  const light = tokensOf(lightRaw);
  const dark = tokensOf(darkRaw);

  const wrap = (t) => ({
    color: Object.fromEntries(Object.entries(t.colors).map(([k, v]) => [k, { value: v, type: 'color' }])),
    radius: Object.fromEntries(Object.entries(t.radii).map(([k, v]) => [k, { value: v, type: 'borderRadius' }])),
    space: Object.fromEntries(Object.entries(t.spacing).map(([k, v]) => [k, { value: v, type: 'spacing' }])),
    type: Object.fromEntries(Object.entries(t.sizes).map(([k, v]) => [k, { value: v, type: k === 'font' || k === 'mono' ? 'fontFamilies' : 'fontSizes' }])),
    motion: Object.fromEntries(Object.entries(t.motion).map(([k, v]) => [k, { value: v, type: 'other' }])),
    shadow: Object.fromEntries(Object.entries(t.shadows).map(([k, v]) => [k, { value: v, type: 'boxShadow' }]))
  });

  const json = {
    $description: 'CaturLab — token desain. Dibuat dari assets/app.css oleh tools/build-tokens.js; jangan disunting tangan.',
    $themes: [
      { name: 'Terang', selectedTokenSets: { global: 'source', light: 'enabled' } },
      { name: 'Gelap', selectedTokenSets: { global: 'source', dark: 'enabled' } }
    ],
    global: {
      radius: wrap(light).radius,
      space: wrap(light).space,
      motion: wrap(light).motion
    },
    light: { color: wrap(light).color, type: wrap(light).type, shadow: wrap(light).shadow },
    dark: { color: wrap(dark).color, shadow: wrap(dark).shadow }
  };
  return { json, lightRaw, darkRaw };
}

function serialise(json) {
  return JSON.stringify(json, null, 2) + '\n';
}

function check() {
  const { json } = build();
  const want = serialise(json);
  const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (want === have) {
    console.log('docs/design-tokens.json sinkron dengan assets/app.css');
    return 0;
  }
  const lines = want.split('\n');
  const old = have.split('\n');
  let i = 0;
  while (i < lines.length && lines[i] === old[i]) i++;
  console.error(`docs/design-tokens.json tidak sinkron (baris ${i + 1})`);
  console.error(`  di CSS : ${lines[i]}`);
  console.error(`  di JSON: ${old[i] === undefined ? '(hilang)' : old[i]}`);
  console.error('jalankan: node tools/build-tokens.js');
  return 1;
}

if (require.main === module) {
  if (process.argv.includes('--check')) process.exit(check());
  const { json } = build();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, serialise(json));
  const count = Object.values(json).reduce((n, set) => n + (set && typeof set === 'object' ? Object.values(set).reduce((m, g) => m + (g && typeof g === 'object' ? Object.keys(g).length : 0), 0) : 0), 0);
  console.log(`docs/design-tokens.json ditulis (${count} token)`);
}

module.exports = { build, serialise, check };
