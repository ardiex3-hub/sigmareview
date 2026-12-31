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

  /* Hitung berapa kali bilah evaluasi digambar dan pernahkah ia menyala
     "live". Dipasang sebelum halaman dimuat supaya tidak ada gerakan yang
     terlewat. */
  await page.addInitScript(() => {
    window.__bilah = { gerak: 0, hidup: 0 };
    const pantau = () => {
      const bar = document.getElementById('whitebar');
      const meter = bar && bar.parentElement;
      if (!bar || !meter) return false;
      new MutationObserver(rec => { window.__bilah.gerak += rec.length })
        .observe(bar, { attributes: true, attributeFilter: ['style'] });
      new MutationObserver(() => { if (meter.dataset.live === '1') window.__bilah.hidup++ })
        .observe(meter, { attributes: true, attributeFilter: ['data-live'] });
      return true;
    };
    if (!pantau()) document.addEventListener('DOMContentLoaded', pantau);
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

  // bilah evaluasi: angka sungguhan, digeser transform (tanpa layout),
  // berlabel aksesibel, dan benar-benar diperbarui selama mesin mencari
  await expect(page.locator('.meter')).toHaveAttribute('aria-label', /Evaluasi|Skakmat/);
  await expect(page.locator('#score')).toHaveText(/^[+\u2212\d#\u2014]/);
  const gayaBilah = await page.locator('#whitebar').evaluate(el => el.getAttribute('style') || '');
  expect(gayaBilah).toMatch(/scaleY\(0?\.\d+\)/);
  expect(gayaBilah).not.toMatch(/height/);
  expect(gayaBilah).not.toMatch(/NaN/);

  await expect.poll(() => page.evaluate(() => window.__bilah.gerak), { timeout: 30000 }).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => window.__bilah.hidup), { timeout: 30000 }).toBeGreaterThan(0);

  // pindah posisi memakai nilai tersimpan: bilah langsung ikut bergeser
  const bergeser = [];
  for (const tombol of ['#first', '#next', '#next', '#last']) {
    await page.click(tombol);
    await page.waitForTimeout(150);
    bergeser.push(await page.locator('#whitebar').evaluate(el => el.getAttribute('style')));
  }
  expect(new Set(bergeser).size).toBeGreaterThan(1);

  /* Grafik evaluasi benar-benar bisa diklik (dulu hanya dekorasi walau
     kursornya pointer dan aria-label-nya menjanjikan klik). */
  const jumlahLangkah = await moves.count();
  const grafik = page.locator('#graph');
  /* Ke tengah layar: header lengket bisa menutupi grafik kalau hanya
     scrollIntoViewIfNeeded(), dan klik mouse tidak punya pemeriksaan hit-target. */
  await grafik.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'auto' }));
  const kotak = await grafik.boundingBox();
  expect(kotak.width).toBeGreaterThan(0);
  await page.mouse.click(kotak.x + kotak.width * 0.75, kotak.y + kotak.height / 2);
  const tujuan = Math.round(0.75 * jumlahLangkah);
  await expect(page.locator('#pos')).toHaveText(`${tujuan} / ${jumlahLangkah}`);
  await expect(grafik).toHaveAttribute('aria-valuenow', String(tujuan));
  await expect(grafik).toHaveAttribute('role', 'slider');

  /* Spasi di tombol yang sedang fokus berarti menekan tombol itu, bukan
     memulai putar otomatis. */
  const prev = page.locator('#prev');
  await prev.click();
  const sesudahKlik = await page.locator('#pos').textContent();
  await prev.focus(); /* peramban bisa berbeda soal fokus setelah klik */
  await expect(prev).toBeFocused();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await expect(page.locator('#pos')).not.toHaveText(sesudahKlik);
  await expect(page.locator('#play')).toHaveAttribute('title', 'Putar otomatis (Spasi)');

  /* Penilai posisi: panel menjawab "kenapa", bukan cuma "berapa". */
  const panel = page.locator('#penilai');
  await panel.scrollIntoViewIfNeeded();
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Penilai posisi');
  await expect(panel).toContainText('Ancaman');
  await expect(panel).toContainText('Rencana');
  await expect(panel.locator('.nilaiUtama b')).toHaveText(/^[+\u2212\d#]/);
  await expect(panel).toContainText(/mesin/);
  expect(await panel.locator('.faktor').count()).toBeGreaterThan(0);
  const lebarFaktor = await panel.locator('.faktor i').first().evaluate(el => getComputedStyle(el, '::before').width);
  expect(lebarFaktor).not.toBe('0px');
  /* kecocokan model dengan mesin dilaporkan, dan saran langkah terisi setelah
     satu langkah pencarian model (dijadwalkan supaya tidak menahan gambar papan) */
  const sumber = await panel.locator('.between span').first().textContent();
  if (/model belajar/.test(sumber)) {
    await expect(panel).toContainText(/rata-rata selisih \d+ cp/);
  } else {
    /* game pendek: bobot belum cukup data, panel harus tetap jujur soal sumbernya */
    await expect(panel).toContainText(/statis|mesin/);
  }
  const saran = panel.locator('[data-peran="saran"]');
  await expect(saran).not.toContainText('mencari', { timeout: 20000 });
  await expect(saran).toContainText(/Saran\s+\S/);

  expect(problems).toEqual([]);
});
