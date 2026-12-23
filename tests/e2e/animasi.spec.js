'use strict';
/* Gerak antarmuka di Chromium sungguhan: yang tidak bisa dibuktikan jsdom
   adalah ukuran, warna hasil hitung, dan apakah animasi CSS benar-benar
   dijalankan peramban. */

const { test, expect } = require('@playwright/test');

test('sorot mengikuti kursor dan menyala di tombol', async ({ page }) => {
  await page.goto('/');
  const tombol = page.locator('#help');
  await tombol.scrollIntoViewIfNeeded();
  const kotak = await tombol.boundingBox();
  await page.mouse.move(kotak.x + kotak.width * 0.7, kotak.y + kotak.height * 0.4);
  await expect.poll(() => tombol.evaluate(el => el.style.getPropertyValue('--mx'))).not.toBe('');
  const posisi = await tombol.evaluate(el => [el.style.getPropertyValue('--mx'), el.style.getPropertyValue('--my')]);
  expect(posisi[0]).toMatch(/^\d+px$/);
  expect(parseInt(posisi[0], 10)).toBeGreaterThan(kotak.width * 0.5);
  /* lapisan sorot (::before) benar-benar terlihat saat ditunjuk; opasitasnya
     dianimasikan, jadi ditunggu sampai menyala penuh */
  await expect.poll(() => tombol.evaluate(el => Number(getComputedStyle(el, '::before').opacity)))
    .toBeGreaterThan(0.5);
});

test('menekan tombol memunculkan riak yang lalu dibersihkan', async ({ page }) => {
  await page.goto('/');
  /* tombol kedalaman: satu-satunya efek kliknya mengganti aria-pressed, jadi
     riak tidak ikut terhapus oleh render ulang isi tombol (mis. ikon suara). */
  const tombol = page.locator('.depths button').first();
  await tombol.scrollIntoViewIfNeeded();
  const kotak = await tombol.boundingBox();
  await page.mouse.move(kotak.x + kotak.width / 2, kotak.y + kotak.height / 2);
  await page.mouse.down();
  const jumlah = await page.locator('.riak').count();   /* riak dibuat sinkron di pointerdown */
  await page.mouse.up();
  expect(jumlah).toBe(1);
  const bentuk = await page.locator('.riak').first().evaluate(el => {
    const st = getComputedStyle(el);
    return { animasi: st.animationName, bulat: st.borderRadius, warna: st.backgroundColor };
  });
  expect(bentuk.animasi).toBe('riak');
  expect(bentuk.bulat).toMatch(/50%|9999px/);
  expect(bentuk.warna).not.toBe('rgba(0, 0, 0, 0)');
  await expect.poll(() => page.locator('.riak').count(), { timeout: 5000 }).toBe(0);
});

test('halaman yang baru dibuka ikut beranimasi', async ({ page }) => {
  await page.goto('/');
  await page.locator('#siteMenu [data-go="puzzle"]').click();
  await expect(page.locator('#puzzles')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getElementById('puzzles').classList.contains('masuk'))).toBe(true);
  /* animasi masuk diputar ulang tepat sebelum dihitung supaya tidak bergantung
     pada sisa waktu kelas .masuk (1,4 detik) */
  const jumlah = await page.evaluate(() => {
    const sec = document.getElementById('puzzles');
    Gerak.masuk(sec);
    return [...sec.children].filter(el => el.getAnimations().length > 0).length;
  });
  expect(jumlah).toBeGreaterThan(1);           /* anak-anaknya menyusul berurutan */
});

test('percikan berhasil tergambar lalu hilang', async ({ page }) => {
  await page.goto('/');
  const n = await page.evaluate(() => {
    const el = document.getElementById('help');
    el.scrollIntoView({ block: 'center' });
    return Gerak.percikan(el, 12);
  });
  expect(n).toBe(12);
  await expect(page.locator('.percikan i')).toHaveCount(12);
  const warnaLain = await page.locator('.percikan i').first().evaluate(el => getComputedStyle(el).backgroundColor);
  expect(warnaLain).not.toBe('rgba(0, 0, 0, 0)');
  await expect.poll(() => page.locator('.percikan').count(), { timeout: 5000 }).toBe(0);
});

test('kurangi gerak: tanpa sorot, riak, atau animasi masuk', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const tombol = page.locator('#help');
  await tombol.scrollIntoViewIfNeeded();
  const kotak = await tombol.boundingBox();
  await page.mouse.move(kotak.x + kotak.width / 2, kotak.y + kotak.height / 2);
  await page.waitForTimeout(120);
  expect(await tombol.evaluate(el => el.style.getPropertyValue('--mx'))).toBe('');

  await page.locator('#sound').click();
  expect(await page.locator('.riak').count()).toBe(0);

  await page.locator('#siteMenu [data-go="puzzle"]').click();
  await expect(page.locator('#puzzles')).toBeVisible();
  expect(await page.evaluate(() => document.getElementById('puzzles').classList.contains('masuk'))).toBe(false);
  const durasi = await page.evaluate(() => getComputedStyle(document.querySelector('#puzzles > *')).animationDuration);
  expect(Math.max(...String(durasi).split(',').map(v => parseFloat(v) || 0))).toBeLessThan(0.05);
});
