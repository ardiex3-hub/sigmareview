'use strict';
/* Suara natural di peramban sungguhan: modul mesin Piper harus siap tanpa
   mengunduh model (63 MB) dan tanpa menyentuh CDN saat halaman dibuka.
   Inferensi sendiri tidak diuji di sini — itu butuh model besar; logika
   antrean dan fallback diuji di tests/voice.test.js. */

const { test, expect } = require('@playwright/test');

test('mesin suara natural siap tanpa mengunduh model', async ({ page }) => {
  const remote = [];
  const failed = [];
  page.on('request', r => {
    const u = r.url();
    if (/huggingface\.co|piper-voices|onnxruntime|\.onnx/.test(u)) remote.push(u);
  });
  page.on('requestfailed', r => failed.push(r.url()));

  await page.goto('/');
  await page.waitForFunction(() => window.NaturalVoice && window.NaturalVoice.available(), null, { timeout: 30000 });

  const st = await page.evaluate(() => window.NaturalVoice.status());
  expect(st.engine).toBe(true);
  expect(st.phase).toBe('idle');
  expect(st.installed).toBe(false);
  expect(st.voice).toBe('id_ID-news_tts-medium');

  /* bobot model dan WASM baru diambil setelah pengguna menekan tombol */
  expect(remote).toEqual([]);
  expect(failed.filter(u => /huggingface\.co|onnxruntime|piper/.test(u))).toEqual([]);
});

test('tombol suara natural muncul di panel coach', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.NaturalVoice && window.NaturalVoice.available(), null, { timeout: 30000 });

  const markup = await page.evaluate(() => ttsBtn());
  expect(markup).toContain('nvBtn');
  expect(markup).toContain('nvProg');
  expect(markup).toContain('nvClear');

  /* label menyebut ukuran unduhan, bukan angka ajaib */
  const label = await page.evaluate(() => nvLabel(NaturalVoice.status()));
  expect(label).toContain('63 MB');
});
