'use strict';
/* Uji tata letak & aksesibilitas di Chromium sungguhan.
   Yang diukur hanya hal yang tidak bisa dibuktikan dari CSS saja:
   ada/tidaknya luapan horizontal, ukuran target sentuh, cincin fokus,
   kepala halaman yang menempel, dan kepatuhan pada prefers-reduced-motion. */

const { test, expect } = require('@playwright/test');

const SIZES = [
  { name: 'ponsel kecil 360', width: 360, height: 740 },
  { name: 'ponsel besar 414', width: 414, height: 860 },
  { name: 'tablet 768', width: 768, height: 1024 },
  { name: 'tablet lebar 900', width: 900, height: 900 },
  { name: 'laptop kecil 1024', width: 1024, height: 768 },
  { name: 'laptop 1280', width: 1280, height: 900 }
];

for (const s of SIZES) {
  test(`tidak ada luapan horizontal @ ${s.name}`, async ({ page }) => {
    await page.setViewportSize({ width: s.width, height: s.height });
    await page.goto('/');
    await expect(page.locator('#submit')).toBeVisible();
    const m = await page.evaluate(() => {
      const inner = window.innerWidth;
      // sebutkan sendiri elemen mana yang meluber, supaya laporan CI informatif
      const culprits = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.right > inner + 1 || r.left < -1) {
          const id = el.id ? '#' + el.id : '';
          const cls = el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '';
          culprits.push(`${el.tagName.toLowerCase()}${id}${cls}[${Math.round(r.left)}..${Math.round(r.right)}]`);
        }
      }
      return { scroll: document.documentElement.scrollWidth, inner, culprits: culprits.slice(0, 8) };
    });
    expect(m.scroll, `lebar dokumen ${m.scroll}px > viewport ${m.inner}px; meluber: ${m.culprits.join(', ') || '(tidak terdeteksi)'}`)
      .toBeLessThanOrEqual(m.inner + 1);
  });
}

test('target sentuh cukup besar di layar ponsel', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  for (const sel of ['#submit', '#theme']) {
    const box = await page.locator(sel).boundingBox();
    expect(box, `${sel} tidak terlihat`).toBeTruthy();
    expect(box.height, `${sel} hanya ${Math.round(box.height)}px`).toBeGreaterThanOrEqual(40);
  }
});

test('cincin fokus terlihat saat menavigasi dengan papan ketik', async ({ page }) => {
  await page.goto('/');
  let visible = false;
  for (let i = 0; i < 8 && !visible; i++) {
    await page.keyboard.press('Tab');
    visible = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return false;
      const st = getComputedStyle(el);
      const outline = st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0;
      const shadow = st.boxShadow && st.boxShadow !== 'none';
      return Boolean(outline || shadow);
    });
  }
  expect(visible, 'tidak ada penanda fokus setelah 8 kali Tab').toBe(true);
});

test('kepala halaman menempel saat halaman digulir', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/');
  const meta = await page.evaluate(() => {
    const h = document.querySelector('header');
    const st = getComputedStyle(h);
    return { position: st.position, z: Number(st.zIndex) || 0, blurred: st.backdropFilter !== 'none' || st.webkitBackdropFilter !== 'none' };
  });
  expect(meta.position).toBe('sticky');
  expect(meta.z).toBeGreaterThan(0);

  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForTimeout(80);
  const y = await page.evaluate(() => document.querySelector('header').getBoundingClientRect().top);
  expect(Math.abs(y)).toBeLessThan(2);
});

test('menghormati prefers-reduced-motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const durs = await page.evaluate(() => {
    const pick = document.querySelector('#submit');
    const st = getComputedStyle(pick);
    return [st.transitionDuration, st.animationDuration];
  });
  for (const d of durs) {
    const seconds = Math.max(...String(d).split(',').map(v => parseFloat(v) || 0));
    expect(seconds, `durasi ${d} terlalu panjang saat reduced-motion`).toBeLessThan(0.05);
  }
});

test('tema gelap tetap punya warna teks yang terbaca', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  const colors = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    return { text: body.color, bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() };
  });
  expect(colors.text).toBeTruthy();
  expect(colors.bg).toMatch(/^#/);
});
