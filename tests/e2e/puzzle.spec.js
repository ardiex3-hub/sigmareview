'use strict';
/* Mode puzzle di Chromium sungguhan: basis data dilayani dari berkas lokal,
   lalu puzzle diselesaikan dengan klik petak, dan papan analisis dibuka.
   Semua permintaan jaringan dipalsukan lewat page.route — tes tidak bergantung
   pada ketersediaan lichess.org saat CI berjalan. */

const { test, expect } = require('@playwright/test');

const STUB = [
  'PuzzleId,FEN,Moves,Rating,Themes',
  'e2e001,7k/p4ppp/8/8/8/8/5PPP/1R4K1 b - - 0 1,a7a6 b1b8,800,mateIn1 short',
  'e2e002,4k3/8/8/3q4/8/8/8/3RK3 b - - 0 1,d5d6 d1d6 e8e7,1500,advantage middlegame',
  'e2e003,k7/6P1/8/8/8/8/8/7K b - - 0 1,a8a7 g7g8q,900,promotion endgame'
].join('\n');

const DAILY = {
  game: { id: 'WcA13kAD', pgn: 'd4 d5' },
  puzzle: {
    id: 'zEkxA', rating: 1939, plays: 49044,
    solution: ['c1c5', 'a5c7', 'c5c6', 'c7c6', 'b2c2', 'c6c2', 'b1c2'],
    themes: ['middlegame', 'advantage', 'veryLong', 'pin'],
    fen: '2kr3r/pp2Qp2/2b2P2/q1p4p/8/4P3/PR2B3/1KR5 w - - 1 1',
    lastMove: 'g2c6', initialPly: 59
  }
};

async function prepare(page) {
  /* pencocokan lewat URL asli, bukan glob, supaya tidak bergantung pada bentuk pola */
  await page.route(url => url.pathname.endsWith('/puzzles.csv'), route =>
    route.fulfill({ status: 200, contentType: 'text/csv; charset=utf-8', body: STUB, headers: { 'cache-control': 'no-store' } }));
  await page.route(url => url.pathname === '/api/puzzle/daily', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DAILY) }));
}

test('menu Puzzle membuka latihan taktik tanpa coach', async ({ page }) => {
  await prepare(page);
  await page.goto('/');
  await page.click('#siteMenu [data-go="puzzle"]');

  await expect(page.locator('#puzzles')).toBeVisible();
  await expect(page.locator('#home')).toBeHidden();
  await expect(page.locator('#pzStats > div')).toHaveCount(4);
  await expect(page.locator('#pzBank')).toContainText('3 puzzle', { timeout: 20000 });

  /* papan: 64 petak, bentuk persegi, dan cukup besar untuk disentuh */
  await page.click('#pzStart');
  await expect(page.locator('#pzBoard .sq')).toHaveCount(64);
  const board = await page.locator('#pzBoard').boundingBox();
  const sq = await page.locator('#pzBoard .sq').first().boundingBox();
  expect(Math.abs(board.width - board.height)).toBeLessThan(2);
  expect(sq.width).toBeGreaterThan(30);

  /* tidak ada coach di mode puzzle */
  await expect(page.locator('#coach')).toBeHidden();
  await expect(page.locator('#puzzles .maouNotes')).toHaveCount(0);
});

test('puzzle diselesaikan dengan klik, lalu papan analisis terbuka', async ({ page }) => {
  await prepare(page);
  await page.goto('/');
  await page.click('#siteMenu [data-go="puzzle"]');
  await page.click('#pzStart');
  await expect(page.locator('#pzBank')).toContainText('3 puzzle', { timeout: 20000 });
  await page.selectOption('#pzTheme', 'mateIn1');
  await page.click('#pzStart');

  await expect(page.locator('#pzTitle')).toContainText('e2e001');
  await page.click('#pzBoard [data-square="b1"]');
  await expect(page.locator('#pzBoard [data-square="b1"]')).toHaveClass(/selected/);
  await page.click('#pzBoard [data-square="b8"]');

  await expect(page.locator('#pzDone')).toBeVisible();
  await expect(page.locator('#pzDoneTitle')).toHaveText('Sempurna!');

  await page.click('#pzAnalyse');
  await expect(page.locator('#pgn')).toHaveValue(/\[SetUp "1"\]/);
  await expect(page.locator('#pgn')).toHaveValue(/Rb8#/);
  await expect(page.locator('#result')).toBeVisible({ timeout: 180000 });
  await expect(page.locator('#moves button')).toHaveCount(2);
  await expect(page.locator('#pzBoard')).toBeHidden();
});

test('puzzle harian Lichess diambil lewat API', async ({ page }) => {
  await prepare(page);
  await page.goto('/');
  await page.click('#siteMenu [data-go="puzzle"]');
  await page.click('#pzDaily');

  await expect(page.locator('#pzTitle')).toContainText('zEkxA');
  await expect(page.locator('#pzRating')).toContainText('1939');
  await expect(page.locator('#pzTurn')).toContainText('Putih');

  /* langkah pertama puzzle harian: benteng c1 menuju c5 */
  await page.click('#pzBoard [data-square="c1"]');
  await page.click('#pzBoard [data-square="c5"]');
  await expect(page.locator("#pzStep")).toContainText("dari 4");
});

test('halaman puzzle tidak meluber di layar ponsel', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await prepare(page);
  await page.goto('/');
  await page.click('#siteMenu [data-go="puzzle"]');
  await page.click('#pzStart');

  const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(m.scroll).toBeLessThanOrEqual(m.inner + 1);

  const hint = await page.locator('#pzHintBtn').boundingBox();
  expect(hint.height).toBeGreaterThanOrEqual(40);
});
