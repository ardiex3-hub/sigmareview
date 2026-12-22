'use strict';
/* Menu utama di Chromium sungguhan. Di sini dibuktikan hal yang tidak bisa
   dijamin jsdom: media query benar-benar menyembunyikan deretan menu di layar
   sempit, panel lipat tidak terpotong header lengket, target sentuh cukup
   besar, dan membuka menu tidak membuat halaman meluber ke samping. */

const { test, expect } = require('@playwright/test');

const PANEL = '#siteMenu';
const TRIGGER = '#menuBtn';

test('laptop: menu tampil mendatar, tombol burger disembunyikan', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator(PANEL)).toBeVisible();
  await expect(page.locator(TRIGGER)).toBeHidden();
  const items = page.locator(`${PANEL} button[data-go]`);
  await expect(items).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    const box = await items.nth(i).boundingBox();
    expect(box, `butir menu ${i} tidak terlihat`).toBeTruthy();
    expect(box.height, `butir menu ${i} hanya ${Math.round(box.height)}px tinggi`).toBeGreaterThanOrEqual(30);
  }
  /* menu berada di antara logo dan alat, bukan menumpuk keduanya */
  const brand = await page.locator('.brand').boundingBox();
  const tools = await page.locator('.tools').boundingBox();
  const nav = await page.locator(PANEL).boundingBox();
  expect(nav.x).toBeGreaterThanOrEqual(brand.x + brand.width - 1);
  expect(nav.x + nav.width).toBeLessThanOrEqual(tools.x + 1);
});

test('ponsel: burger membuka panel lipat, Esc menutupnya', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator(PANEL)).toBeHidden();
  await expect(page.locator(TRIGGER)).toBeVisible();

  const header = await page.locator('header').boundingBox();
  await page.locator(TRIGGER).click();
  await expect(page.locator(PANEL)).toBeVisible();
  await expect(page.locator(TRIGGER)).toHaveAttribute('aria-expanded', 'true');

  const nav = await page.locator(PANEL).boundingBox();
  expect(nav.y, 'panel harus di bawah header, bukan menimpanya').toBeGreaterThanOrEqual(header.y + header.height - 1);

  /* target sentuh butir menu nyaman untuk jari */
  const items = page.locator(`${PANEL} button[data-go]`);
  await expect(items).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    const box = await items.nth(i).boundingBox();
    expect(box.height, `butir ${i} hanya ${Math.round(box.height)}px`).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }

  /* panel tidak boleh membuat halaman bisa digeser ke samping */
  const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(m.scroll, `halaman meluber: ${m.scroll}px > ${m.inner}px`).toBeLessThanOrEqual(m.inner + 1);

  await page.keyboard.press('Escape');
  await expect(page.locator(PANEL)).toBeHidden();
  await expect(page.locator(TRIGGER)).toHaveAttribute('aria-expanded', 'false');
});

test('butir menu benar-benar memindahkan tampilan', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.locator(`${PANEL} button[data-go="import"]`).click();
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#pgn')).toBeFocused();

  await page.locator(`${PANEL} button[data-go="guide"]`).click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.keyboard.press('Escape');

  /* tanpa game, butir Laporan menjelaskan keadaannya, bukan diam saja */
  await page.locator(`${PANEL} button[data-go="report"]`).click();
  await expect(page.locator('#importMsg')).toContainText('Belum ada game');
});

test('tab dari awal halaman bisa mencapai seluruh butir menu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  /* urutan fokus nyata diperiksa dengan Tab sungguhan */
  const found = new Set();
  for (let i = 0; i < 20 && found.size < 6; i++) {
    await page.keyboard.press('Tab');
    const go = await page.evaluate(() => document.activeElement && document.activeElement.dataset && document.activeElement.dataset.go);
    if (go) found.add(go);
  }
  expect([...found].sort()).toEqual(['guide', 'import', 'puzzle', 'report', 'review', 'train']);
});
