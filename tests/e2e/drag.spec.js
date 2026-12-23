'use strict';
/* Seret-lepas bidak di Chromium sungguhan.
   jsdom tidak punya Pointer Events maupun Web Animations, jadi hanya di sini
   bisa dibuktikan bahwa (a) bidak benar-benar bisa digeser dengan tetikus/touch,
   (b) langkah yang dijatuhkan masuk lewat jalur yang sama dengan klik, dan
   (c) animasi langkah dipanggil — kecuali bila perangkat meminta kurangi gerak. */

const { test, expect } = require('@playwright/test');

/* Posisi ujung game uji: setelah 5. Qxf3 hitam melangkah, jadi papan dibalik
   ke awal dulu sebelum menyeret bidak putih. */
const PGN = `[Event "Seret-lepas"]
[Site "?"]
[Date "2024.01.01"]
[White "Putih"]
[Black "Hitam"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 1-0`;

const pusat = async (page, sel) => {
  const b = await page.locator(sel).boundingBox();
  if (!b) throw new Error('petak tidak terlihat: ' + sel);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

/* Seret dengan tetikus: berhenti sesaat di tengah jalan supaya ambang 6 px
   terlewati dan bayangan bidak sempat terpasang. */
async function seret(page, dari, ke) {
  const a = await pusat(page, dari);
  const b = await pusat(page, ke);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 12, a.y + 12, { steps: 4 });
  const hantu = page.locator('.dragPiece');
  await expect(hantu).toHaveCount(1);
  await expect(hantu).toBeVisible();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
  await expect(hantu).toHaveCount(0);
}

test('papan puzzle menerima seret, dan langkahnya dianimasikan', async ({ page }) => {
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));

  await page.goto('/');
  await page.click('#siteMenu [data-go="puzzle"]');
  await page.click('#pzStart');
  await expect(page.locator('#pzBank')).toContainText('9.000 puzzle', { timeout: 30000 });

  await page.selectOption('#pzTheme', 'mateIn1');
  await page.click('#pzStart');

  /* tunggu sampai giliran benar-benar milik penyelesai: pada sebagian puzzle
     langkah pertama adalah balasan lawan yang dimainkan otomatis (260 ms). */
  await page.waitForFunction(() => {
    const c = window.Puzzle.current;
    if (!c || c.p.line.length !== 1) return false;
    const who = /Putih/.test(document.getElementById('pzWho').textContent) ? 'w' : 'b';
    if (c.chess.turn() !== who) return false;
    const u = c.p.line[c.step] || '';
    const p = c.chess.get(u.slice(0, 2));
    return !!(p && p.color === who);
  });

  /* hitung panggilan Web Animations setelah aplikasi siap (bukan animasi lain) */
  await page.evaluate(() => {
    window.__fx = 0;
    const asli = Element.prototype.animate;
    Element.prototype.animate = function (...a) { window.__fx++; return asli.apply(this, a); };
  });

  const u = await page.evaluate(() => window.Puzzle.current.p.line[window.Puzzle.current.step]);
  const dari = `#pzBoard [data-square="${u.slice(0, 2)}"]`;
  const ke = `#pzBoard [data-square="${u.slice(2, 4)}"]`;

  /* DIAGNOSTIK sementara */
  await page.evaluate(() => {
    window.__ev = [];
    const rec = e => {
      const sq = e.target && e.target.closest && e.target.closest('[data-square]');
      window.__ev.push(e.type + ':' + (sq ? sq.dataset.square : (e.target && (e.target.id || e.target.tagName))));
    };
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'mousedown', 'mouseup', 'click'].forEach(t => window.addEventListener(t, rec, true));
  });
  const diag = await page.evaluate(() => {
    const c = window.Puzzle.current;
    return { done: c.done, turn: c.chess.turn(), who: document.getElementById('pzWho').textContent, u: window.__u, step: c.step, line: c.p.line, dari: null };
  });
  diag.dari = dari;

  /* bayangan mengikuti jari dan petak tujuan diberi cincin */
  const a = await pusat(page, dari);
  const b = await pusat(page, ke);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 12, a.y + 12, { steps: 4 });
  diag.ghost = await page.locator('.dragPiece').count();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  diag.over = await page.locator(ke).getAttribute('class');
  await page.mouse.up();
  await page.waitForTimeout(500);
  diag.ev = await page.evaluate(() => window.__ev.slice(0, 40));
  diag.done = await page.locator('#pzDone').isVisible();
  diag.fx = await page.evaluate(() => window.__fx);
  const ringkas = 'ghost=' + diag.ghost + ' over=' + /dragOver/.test(diag.over || '')
    + ' done=' + diag.done + ' fx=' + diag.fx + ' turn=' + diag.turn + ' who=' + diag.who
    + ' step=' + diag.step + ' line=' + diag.line + ' dari=' + diag.dari
    + ' ev=' + (diag.ev || []).slice(0, 14).join(',');
  expect(ringkas).toBe('');
});

test('seret bidak di papan analisis membuka cabang, bukan melompat', async ({ page }) => {
  test.setTimeout(240000);
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));

  await page.goto('/');
  await page.locator('[data-d="10"]').click();
  await page.locator('#pgn').fill(PGN);
  await page.locator('#submit').click();
  await expect(page.locator('#result')).toBeVisible({ timeout: 200000 });

  await page.click('#first');
  await expect(page.locator('#board [data-square="e2"] img')).toHaveCount(1);

  await page.evaluate(() => {
    window.__fx = 0;
    const asli = Element.prototype.animate;
    Element.prototype.animate = function (...a) { window.__fx++; return asli.apply(this, a); };
  });

  await seret(page, '#board [data-square="e2"]', '#board [data-square="e4"]');

  await expect(page.locator('#branchBar')).toBeVisible();
  await expect(page.locator('#branchBar')).toContainText('Cabang');
  await expect(page.locator('#board [data-square="e4"] img')).toHaveCount(1);
  await expect(page.locator('#board [data-square="e2"] img')).toHaveCount(0);
  expect(await page.evaluate(() => window.__fx)).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test('permintaan kurangi gerak: bidak tetap bisa diseret tanpa animasi', async ({ page }) => {
  test.setTimeout(240000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('[data-d="10"]').click();
  await page.locator('#pgn').fill(PGN);
  await page.locator('#submit').click();
  await expect(page.locator('#result')).toBeVisible({ timeout: 200000 });

  await page.click('#first');
  await page.evaluate(() => {
    window.__fx = 0;
    const asli = Element.prototype.animate;
    Element.prototype.animate = function (...a) { window.__fx++; return asli.apply(this, a); };
  });

  await seret(page, '#board [data-square="g1"]', '#board [data-square="f3"]');
  await expect(page.locator('#branchBar')).toContainText('Cabang');
  expect(await page.evaluate(() => window.__fx)).toBe(0);
});
