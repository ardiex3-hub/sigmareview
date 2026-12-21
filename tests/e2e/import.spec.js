'use strict';
/* Impor dari akun di browser sungguhan. Semua permintaan jaringan dipalsukan
   lewat page.route, jadi tes ini tidak bergantung pada Lichess/Chess.com
   (dan tetap berjalan saat CI sedang offline dari layanan itu). */

const { test, expect } = require('@playwright/test');

const LICHESS_PGN = `[Event "Test Arena"]
[Site "https://lichess.org/abcdefgh"]
[Date "2026.11.25"]
[White "Alpha"]
[Black "Beta"]
[Result "1-0"]
[ECO "C20"]
[Opening "King's Pawn Game"]
[TimeControl "180+0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

test('impor dari Lichess memuat daftar lalu menjalankan review', async ({ page }) => {
  let asked = null;
  await page.route('https://lichess.org/api/games/user/**', route => {
    asked = route.request().url();
    route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', body: LICHESS_PGN });
  });

  await page.goto('/');
  await expect(page.locator('#importUser')).toBeVisible();
  await expect(page.locator('#importSite button')).toHaveCount(2);

  await page.fill('#importUser', 'Alpha');
  await page.click('#importGo');

  const items = page.locator('.impGame');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Alpha');
  await expect(items.first()).toContainText('Beta');
  await expect(page.locator('#importMsg')).toContainText('1 permainan terbaru dari Lichess');
  expect(asked, 'permintaan harus ke API Lichess dengan batas 10').toContain('max=10');

  await items.first().click();
  await expect(page.locator('#pgn')).toHaveValue(/1\. e4 e5/);
  await expect(page.locator('#progress')).toBeVisible();
});

test('Chess.com yang memblokir browser memberi jalan mundur yang jelas', async ({ page }) => {
  await page.route('https://api.chess.com/**', route => route.abort());

  await page.goto('/');
  await page.click('#importSite [data-site="chesscom"]');
  await expect(page.locator('#importSite [data-site="chesscom"]')).toHaveAttribute('aria-pressed', 'true');

  await page.fill('#importUser', 'hikaru');
  await page.click('#importGo');

  const msg = page.locator('#importMsg');
  await expect(msg).toContainText('Tidak bisa menghubungi Chess.com');
  await expect(msg).toContainText('tempel');
  const link = msg.locator('a');
  await expect(link).toHaveAttribute('href', 'https://www.chess.com/games/archive/hikaru');
  await expect(link).toHaveAttribute('rel', 'noopener');
  // form utama tetap bisa dipakai: tidak ada galat palsu yang menghalangi
  await expect(page.locator('#error')).toHaveText('');
});

test('daftar impor tidak membuat halaman meluber di ponsel', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route('https://lichess.org/api/games/user/**', route => route.fulfill({
    status: 200, contentType: 'application/x-chess-pgn',
    body: LICHESS_PGN.replace('abcdefgh', '12345678')
  }));
  await page.goto('/');
  await page.fill('#importUser', 'Alpha');
  await page.click('#importGo');
  await expect(page.locator('.impGame')).toHaveCount(1);
  const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(m.scroll, `dokumen ${m.scroll}px > viewport ${m.inner}px`).toBeLessThanOrEqual(m.inner + 1);
});
