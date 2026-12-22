'use strict';
/* Mode puzzle di Chromium sungguhan dengan basis data ASLI (puzzles.csv dari
   server lokal, 9.000 baris), lalu menuju papan analisis.
   Hanya API puzzle harian Lichess yang dipalsukan lewat page.route, karena tes
   tidak boleh bergantung pada ketersediaan lichess.org saat CI berjalan. */

const { test, expect } = require('@playwright/test');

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

/* buka mode puzzle lewat menu (burger di layar sempit) */
async function openPuzzle(page, mobile) {
  if (mobile) await page.click('#menuBtn');
  await page.click('#siteMenu [data-go="puzzle"]');
  await expect(page.locator('#puzzles')).toBeVisible();
}

test('menu Puzzle memuat 9.000 puzzle dan papannya rapi', async ({ page }) => {
  await page.goto('/');
  await openPuzzle(page);
  await expect(page.locator('#home')).toBeHidden();
  await expect(page.locator('#pzStats > div')).toHaveCount(4);

  await page.click('#pzStart');
  await expect(page.locator('#pzBank')).toContainText('9.000 puzzle', { timeout: 30000 });
  await expect(page.locator('#pzBoard .sq')).toHaveCount(64);

  const board = await page.locator('#pzBoard').boundingBox();
  const sq = await page.locator('#pzBoard .sq').first().boundingBox();
  expect(Math.abs(board.width - board.height)).toBeLessThan(2);
  expect(sq.width).toBeGreaterThan(30);

  /* tidak ada coach di mode puzzle */
  await expect(page.locator('#coach')).toBeHidden();
  await expect(page.locator('#puzzles .maouNotes')).toHaveCount(0);
  await expect(page.locator('#pzTitle')).toContainText('Puzzle');
});

test('puzzle diselesaikan dengan klik, lalu papan analisis terbuka', async ({ page }) => {
  await page.goto('/');
  await openPuzzle(page);
  await page.click('#pzStart');
  await expect(page.locator('#pzBank')).toContainText('9.000 puzzle', { timeout: 30000 });

  /* ambil puzzle termudah yang pasti: tema skakmat satu langkah */
  const first = await page.evaluate(() => window.Puzzle.current && window.Puzzle.current.p.id);
  await page.selectOption('#pzTheme', 'mateIn1');
  await page.click('#pzStart');
  await page.waitForFunction(id => window.Puzzle.current && window.Puzzle.current.p.id !== id, first);
  await page.waitForFunction(() => window.Puzzle.current && window.Puzzle.current.p.line.length === 1);

  const info = await page.evaluate(() => {
    const c = window.Puzzle.current;
    return { id: c.p.id, line: c.p.line, rating: c.p.rating };
  });
  expect(info.line.length).toBe(1);

  /* mainkan langkah solusi langsung dari state aplikasi (bukan tebakan) */
  const u = info.line[0];
  await page.click(`#pzBoard [data-square="${u.slice(0, 2)}"]`);
  await expect(page.locator(`#pzBoard [data-square="${u.slice(0, 2)}"]`)).toHaveClass(/selected/);
  await page.click(`#pzBoard [data-square="${u.slice(2, 4)}"]`);

  await expect(page.locator('#pzDone')).toBeVisible();
  await expect(page.locator('#pzDoneTitle')).toHaveText('Sempurna!');
  await expect(page.locator('#pzDoneMeta')).toContainText(String(info.rating));

  await page.click('#pzAnalyse');
  await expect(page.locator('#pgn')).toHaveValue(/\[SetUp "1"\]/);
  await expect(page.locator('#pgn')).toHaveValue(/\[FEN "/);
  await expect(page.locator('#result')).toBeVisible({ timeout: 180000 });
  await expect(page.locator('#moves button')).toHaveCount(2);
  await expect(page.locator('#pzBoard')).toBeHidden();
});

test('puzzle harian Lichess diambil lewat API', async ({ page }) => {
  await page.route('**/api/puzzle/daily', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DAILY) }));

  await page.goto('/');
  await openPuzzle(page);
  await page.click('#pzDaily');

  await expect(page.locator('#pzTitle')).toContainText('zEkxA');
  await expect(page.locator('#pzRating')).toContainText('1939');
  await expect(page.locator('#pzTurn')).toContainText('Putih');

  /* langkah pertama puzzle harian: benteng c1 menangkap di c5 */
  await page.click('#pzBoard [data-square="c1"]');
  await page.click('#pzBoard [data-square="c5"]');
  await expect(page.locator('#pzStep')).toContainText('dari 4');
});

test('halaman puzzle tidak meluber di layar ponsel', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await openPuzzle(page, true);
  await page.click('#pzStart');
  await expect(page.locator('#pzBoard .sq')).toHaveCount(64);

  const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(m.scroll).toBeLessThanOrEqual(m.inner + 1);

  const hint = await page.locator('#pzHintBtn').boundingBox();
  expect(hint.height).toBeGreaterThanOrEqual(40);
});
