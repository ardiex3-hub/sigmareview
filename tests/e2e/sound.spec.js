'use strict';
/* Suara bidak di peramban sungguhan: delapan berkas WAV harus tersaji dengan
   tipe audio yang benar, dan aplikasi harus memuatnya ke Web Audio setelah
   pengguna menyentuh halaman. */

const { test, expect } = require('@playwright/test');

const FILES = ['move', 'capture', 'castle', 'check', 'promote', 'mate', 'correct', 'wrong'];

test('delapan berkas suara tersaji sebagai audio/wav', async ({ request }) => {
  for (const name of FILES) {
    const res = await request.get('/assets/sfx/' + name + '.wav');
    expect(res.status(), name).toBe(200);
    expect(res.headers()['content-type'], name).toContain('audio/wav');
    const body = await res.body();
    expect(body.subarray(0, 4).toString('ascii'), name).toBe('RIFF');
    expect(body.length, name).toBeLessThan(40 * 1024);
  }
});

test('sampel suara dimuat setelah sentuhan pertama', async ({ page }) => {
  await page.goto('/');
  const asked = [];
  page.on('request', r => {
    if (/\/assets\/sfx\/.+\.wav$/.test(r.url())) asked.push(r.url());
  });

  /* sentuhan pertama membangun AudioContext, lalu delapan berkas diminta */
  await page.click('#sound');
  await page.click('#sound');
  await page.waitForFunction(() => Sound.ready === 8, null, { timeout: 15000 });

  expect(asked.length).toBeGreaterThanOrEqual(8);
  const ready = await page.evaluate(() => Sound.ready);
  expect(ready).toBe(8);
});

test('tombol suara tetap menyala/mati dengan benar', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#sound');
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false');
  await page.click('#sound');
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true');
});
