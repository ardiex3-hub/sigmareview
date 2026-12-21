#!/usr/bin/env node
/**
 * Builds openings.txt from the lichess-org/chess-openings TSVs (CC0-1.0).
 *
 *   node tools/build-openings.js a.tsv b.tsv c.tsv d.tsv e.tsv > openings.txt
 *
 * Output format: ECO|Name|uci uci uci ... (one line per theory line, sorted by length).
 * Needs chess.js at build time only (dev dependency, not shipped).
 */
'use strict';
const fs = require('fs');
let Chess;
try { ({ Chess } = require('chess.js')); }
catch (e) {
  try { ({ Chess } = require('/tmp/chessjs/package/chess.js')); }
  catch (e2) {
    console.error('chess.js not found. Install it (npm i chess.js) or pass NODE_PATH.');
    process.exit(1);
  }
}

const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node tools/build-openings.js a.tsv b.tsv c.tsv d.tsv e.tsv');
  process.exit(1);
}

const seen = new Map();
let rows = 0, skipped = 0, maxPly = 0;

for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n').slice(1);
  for (const row of lines) {
    const [eco, name, pgn] = row.split('\t');
    if (!pgn) continue;
    rows++;
    const sans = pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter(Boolean);
    const c = new Chess();
    const ucis = [];
    let ok = true;
    for (const san of sans) {
      try {
        const m = c.move(san);
        if (!m) { ok = false; break; }
        ucis.push(m.from + m.to + (m.promotion || ''));
      } catch (e) { ok = false; break; }
    }
    if (!ok || !ucis.length) { skipped++; continue; }
    const key = ucis.join(' ');
    const prev = seen.get(key);
    if (!prev || name.length > prev.name.length) seen.set(key, { eco, name, key, n: ucis.length });
    if (ucis.length > maxPly) maxPly = ucis.length;
  }
}

const out = [...seen.values()].sort((x, y) => x.n - y.n || x.key.localeCompare(y.key));
const body = ['# Opening book for CaturLab — derived from lichess-org/chess-openings (CC0-1.0)',
              '# format: ECO|Name|uci-uci-uci...   (one line per theory line)',
              ...out.map(l => `${l.eco}|${l.name}|${l.key}`)].join('\n') + '\n';
process.stdout.write(body);
console.error(`rows: ${rows}  lines: ${out.length}  skipped: ${skipped}  max plies: ${maxPly}  bytes: ${body.length}`);
