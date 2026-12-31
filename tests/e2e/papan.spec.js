'use strict';
/* Gerak papan & bidak di Chromium sungguhan: yang tidak bisa dibuktikan jsdom
   adalah apakah CSS-nya benar-benar dipasang peramban (nama animasi, jeda
   berjenjang, opasitas lapisan sorot).

   Papan yang dipakai adalah papan puzzle karena bisa dibuka cepat tanpa mesin;
   animasinya sendiri milik setiap papan berkelas .board, termasuk papan
   analisis dan papan latihan. */

const { test, expect } = require('@playwright/test');

async function bukaPapan(page) {
  await page.goto('/');
  await page.click('#siteMenu [data-go="puzzle"]');
  await expect(page.locator('#puzzles')).toBeVisible();
  await page.click('#pzStart');
  await expect(page.locator('#pzBoard .sq')).toHaveCount(64, { timeout: 30000 });
}

test('bidak masuk berurutan dengan jeda per lajur', async ({ page }) => {
  await bukaPapan(page);
  const hasil = await page.evaluate(async () => {
    const b = document.getElementById('pzBoard');
    const ok = PapanGerak.masuk(b);
    /* gaya dan animasi baru terpasang setelah satu bingkai; tanpa jeda ini
       jumlah animasi yang terbaca bisa kurang dari jumlah bidak. */
    await new Promise(r => setTimeout(r, 80));
    const imgs = [...b.querySelectorAll('.sq img')];
    const hidup = imgs.filter(el => el.getAnimations().length > 0).length;
    const nama = imgs.length ? getComputedStyle(imgs[0]).animationName : '';
    /* gelombang per lajur: setidaknya ada dua jeda berbeda di antara bidak */
    const jeda = [...new Set(imgs.map(el => getComputedStyle(el).animationDelay))];
    return { ok, hidup, total: imgs.length, nama, jeda };
  });
  expect(hasil.ok).toBe(true);
  /* puzzle dipilih acak, jadi jumlah bidaknya bervariasi (bukan selalu >10) */
  expect(hasil.total).toBeGreaterThanOrEqual(4);
  expect(hasil.hidup).toBe(hasil.total);              /* semua bidak ikut beranimasi */
  expect(hasil.nama).toBe('bidakMasuk');
  expect(hasil.jeda.length).toBeGreaterThan(1);        /* gelombang kiri ke kanan */
  await expect(page.locator('#pzBoard')).not.toHaveClass(/papanMasuk/);
});

test('cahaya papan mengikuti kursor', async ({ page }) => {
  await bukaPapan(page);
  const board = page.locator('#pzBoard');
  /* page.mouse tidak menggulung sendiri: pastikan papan benar-benar terlihat
     dulu, kalau tidak kursor jatuh di luar viewport dan tidak ada yang disorot */
  await board.scrollIntoViewIfNeeded();
  const kotak = await board.boundingBox();
  await page.mouse.move(kotak.x + kotak.width * 0.75, kotak.y + kotak.height * 0.25);
  await expect.poll(() => board.evaluate(el => el.style.getPropertyValue('--bx'))).toMatch(/%$/);
  const posisi = await board.evaluate(el => [el.style.getPropertyValue('--bx'), el.style.getPropertyValue('--by')]);
  expect(parseFloat(posisi[0])).toBeGreaterThan(60);
  expect(parseFloat(posisi[1])).toBeLessThan(40);
  await expect.poll(async () => board.evaluate(el => Number(getComputedStyle(el, '::after').opacity)))
    .toBeGreaterThan(0.5);
});

test('langkah memicu kilat petak, tangkapan memicu serpihan', async ({ page }) => {
  await bukaPapan(page);
  const hasil = await page.evaluate(() => {
    const b = document.getElementById('pzBoard');
    const c = new Chess();
    /* bersihkan kilat sisa gambar pertama puzzle supaya hitungannya pasti */
    b.querySelectorAll('.kilat').forEach(el => el.classList.remove('kilat'));
    const biasa = PapanGerak.sesudah(b, { isi: 64, langkah: { from: 'e2', to: 'e4', flags: 'b', piece: 'p' }, catur: c });
    const kilat = b.querySelectorAll('.sq.kilat').length;
    const nama = b.querySelector('.sq.kilat') ? getComputedStyle(b.querySelector('.sq.kilat'), '::before').animationName : '';
    const tangkap = PapanGerak.sesudah(b, { isi: 64, langkah: { from: 'd4', to: 'e5', flags: 'c', piece: 'p' }, catur: c });
    const serpih = b.querySelectorAll('.serpih i').length;
    const namaSerpih = b.querySelector('.serpih i') ? getComputedStyle(b.querySelector('.serpih i')).animationName : '';
    return { biasa, kilat, nama, tangkap, serpih, namaSerpih };
  });
  expect(hasil.biasa.kilat).toBe(2);
  expect(hasil.kilat).toBe(2);
  expect(hasil.nama).toBe('kilatPetak');
  expect(hasil.tangkap.serpih).toBe(8);
  expect(hasil.serpih).toBe(8);
  expect(hasil.namaSerpih).toBe('serpihPudar');
  await expect.poll(() => page.locator('.serpih').count(), { timeout: 5000 }).toBe(0);
});

test('skakmat mengguncang papan dan raja bergoyang saat diskak', async ({ page }) => {
  await bukaPapan(page);
  const hasil = await page.evaluate(() => {
    const b = document.getElementById('pzBoard');
    const c = new Chess();
    const raja = PapanGerak.rajaDi(c);
    const goyang = PapanGerak.skak(b, raja);
    const namaGoyang = goyang ? getComputedStyle(goyang).animationName : '';
    const cincin = goyang ? getComputedStyle(goyang, '::before').animationName : '';
    const mat = PapanGerak.mat(b);
    const namaMat = getComputedStyle(b).animationName;
    const lingkaran = PapanGerak.promosi(b, 'e8') ? getComputedStyle(b.querySelector('[data-square="e8"]'), '::before').animationName : '';
    return { raja, namaGoyang, cincin, mat, namaMat, lingkaran };
  });
  expect(hasil.raja).toMatch(/^[a-h][1-8]$/);
  expect(hasil.namaGoyang).toBe('rajaGoyang');
  expect(hasil.cincin).toBe('denyutSkak');
  expect(hasil.mat).toBe(true);
  expect(hasil.namaMat).toBe('guncangPapan');
  expect(hasil.lingkaran).toBe('promosiKilau');
});

test('kurangi gerak: papan benar-benar diam', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await bukaPapan(page);
  const board = page.locator('#pzBoard');
  await board.scrollIntoViewIfNeeded();
  const kotak = await board.boundingBox();
  await page.mouse.move(kotak.x + kotak.width / 2, kotak.y + kotak.height / 2);
  await page.waitForTimeout(150);
  const hasil = await page.evaluate(() => {
    const b = document.getElementById('pzBoard');
    return {
      bx: b.style.getPropertyValue('--bx'),
      masuk: PapanGerak.masuk(b),
      kilat: PapanGerak.kilat(b, 'e2', 'e4'),
      serpih: PapanGerak.serpih(b, 'e5'),
      gerak: b.querySelectorAll('.kilat,.serpih').length,
      masukKelas: b.classList.contains('papanMasuk')
    };
  });
  expect(hasil.bx).toBe('');
  expect(hasil.masuk).toBe(false);
  expect(hasil.kilat).toBe(0);
  expect(hasil.serpih).toBe(0);
  expect(hasil.gerak).toBe(0);
  expect(hasil.masukKelas).toBe(false);
});
