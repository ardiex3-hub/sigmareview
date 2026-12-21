'use strict';
/* Uji ujung-ke-ujung di Chromium sungguhan: Stockfish WASM asli, bukan mesin tiruan.
   Ini satu-satunya tes yang membuktikan analisis benar-benar berjalan di browser.

   Hanya dijalankan di CI (atau lokal bila sudah `npx playwright install chromium`). */

const { test, expect } = require('@playwright/test');

const PGN = `[Event "Uji ujung-ke-ujung"]
[Site "?"]
[Date "2024.01.01"]
[White "Putih"]
[Black "Hitam"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 1-0`;

test('halaman utama memuat tanpa galat konsol', async ({ page }) => {
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });

  await page.goto('/');
  await expect(page.locator('#pgn')).toBeVisible();
  await expect(page.locator('#submit')).toBeEnabled();
  expect(problems).toEqual([]);
});

test('review berjalan dengan Stockfish WASM asli', async ({ page }) => {
  test.setTimeout(240000);

  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });

  const engineLoaded = [];
  page.on('requestfinished', r => {
    if (/stockfish-19-lite-single\.(js|wasm)/.test(r.url())) engineLoaded.push(r.url().split('/').pop());
  });

  await page.goto('/');
  await page.locator('[data-d="10"]').click();
  await page.locator('#pgn').fill(PGN);
  await page.locator('#submit').click();

  // analisis selesai -> panel hasil tampil
  await expect(page.locator('#result')).toBeVisible({ timeout: 200000 });
  await expect(page.locator('#summary')).toContainText('Depth 10');

  // mesin benar-benar diunduh dan dijalankan
  expect(engineLoaded).toContain('stockfish-19-lite-single.js');
  expect(engineLoaded).toContain('stockfish-19-lite-single.wasm');

  // langkah, label, akurasi, dan laporan terisi
  const moves = page.locator('#moves button');
  expect(await moves.count()).toBeGreaterThanOrEqual(9);
  expect(await page.locator('#moves .badge').count()).toBeGreaterThan(0);
  await expect(page.locator('#players')).toContainText('%');
  await expect(page.locator('#gameReport')).toContainText('ACPL');
  await expect(page.locator('#gameReport')).toContainText('Skor performa');

  // data pembukaan dimuat lewat HTTP dan menandai langkah teori
  await expect(page.locator('#moves .bookMark').first()).toBeVisible({ timeout: 30000 });

  // grafik dan papan terender
  expect(await page.locator('#board .sq').count()).toBe(64);

  expect(problems).toEqual([]);
});
