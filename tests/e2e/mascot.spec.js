'use strict';
/* Maskot Maou di Chromium sungguhan. Yang dibuktikan di sini hanya hal yang
   tidak bisa dijamin jsdom: berkas SVG benar-benar terurai oleh mesin browser
   (bukan sekadar ada di disk) dan pemasangannya di halaman berjalan. */

const { test, expect } = require('@playwright/test');

test('aset maskot benar-benar terurai di browser', async ({ page }) => {
  const gagal = [];
  page.on('requestfailed', r => { if (r.url().includes('maou.svg')) gagal.push(r.url()); });
  page.on('response', r => { if (r.url().includes('maou.svg') && r.status() >= 400) gagal.push(r.status() + ' ' + r.url()); });

  await page.goto('/');
  const dims = await page.evaluate(async () => {
    const img = new Image();
    img.src = '/assets/maou.svg';
    await img.decode();
    return { w: img.naturalWidth, h: img.naturalHeight };
  });
  expect(dims, 'SVG harus terurai menjadi gambar 96x96').toEqual({ w: 96, h: 96 });
  expect(gagal, 'tidak boleh ada permintaan maskot yang gagal').toEqual([]);
});

test('maskot terpasang di layar analisis dan panel coach', async ({ page }) => {
  await page.goto('/');

  const big = page.locator('#progress .maouBig');
  await expect(big).toHaveAttribute('src', './assets/maou.svg');
  await expect(big).toHaveAttribute('alt', '');

  const info = await page.evaluate(() => {
    window.coach();
    const av = document.querySelector('#coach .maouAvatar');
    const nama = document.querySelector('#coach .maouName b');
    return {
      src: av && av.getAttribute('src'),
      alt: av && av.getAttribute('alt'),
      nama: nama && nama.textContent,
      jumlah: document.querySelectorAll('#coach .maouAvatar').length
    };
  });
  expect(info.src).toBe('./assets/maou.svg');
  expect(info.alt).toBe('');
  expect(info.nama).toBe('Maou');
  expect(info.jumlah).toBe(1);

  // avatar tetap terbaca di tema gelap (latar mint, bukan putih transparan)
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  const bg = await page.evaluate(() => {
    window.coach();
    return getComputedStyle(document.querySelector('#coach .maouAvatar')).backgroundColor;
  });
  expect(bg).not.toBe('rgba(0, 0, 0, 0)');
});

test('maskot tidak membuat halaman meluber di ponsel', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.evaluate(() => { window.coach(); });
  const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(m.scroll).toBeLessThanOrEqual(m.inner + 1);
});
