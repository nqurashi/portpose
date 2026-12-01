// Dev helper: screenshot routes at phone and desktop widths and report console errors and horizontal overflow.
// Usage: node scripts/shoot.mjs <outDir> [baseUrl] [...routes]   (FULL=1 for full-page shots)
import { chromium } from '@playwright/test';

const [, , outDir, base = 'http://localhost:4173', ...routes] = process.argv;
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
for (const [name, vp] of [
  ['m', { width: 390, height: 844 }],
  ['d', { width: 1440, height: 900 }],
]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  for (const r of routes.length ? routes : ['/']) {
    await page.goto(base + r, { waitUntil: 'networkidle' });
    const file = `${outDir}/${name}${r.replace(/\//g, '_') || '_'}.png`;
    await page.screenshot({ path: file, fullPage: process.env.FULL === '1' });
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(name, r, 'overflowX=', sw, errors.length ? 'ERRORS: ' + errors.join(' | ') : 'ok');
    errors.length = 0;
  }
  await ctx.close();
}
await browser.close();
