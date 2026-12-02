#!/usr/bin/env node
/**
 * Performance check for release evidence: loads each page in Chrome with mobile CPU and
 * network throttling (4x CPU, ~1.6 Mbps / 150 ms RTT) and reports LCP, CLS and bytes
 * transferred on first load. Run against a local static build:
 *   node scripts/serve.mjs out & node scripts/measure-perf.mjs http://localhost:4173
 */
import { chromium, devices } from '@playwright/test';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const routes = ['/', '/create/', '/photo-sizes/', '/photo-tips/', '/faq/'];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const rows = [];
for (const r of routes) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0;
  let js = 0;
  cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
  const types = new Map();
  cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', (e) => {
    if (types.get(e.requestId) === 'Script') js += e.encodedDataLength;
  });
  await page.addInitScript(() => {
    window.__lcp = 0;
    window.__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__lcp = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto(base + r, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => ({
    lcp: window.__lcp,
    cls: window.__cls,
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
  }));
  rows.push({
    route: r,
    'FCP ms': Math.round(m.fcp),
    'LCP ms': Math.round(m.lcp),
    CLS: Number(m.cls.toFixed(3)),
    'total kB': Math.round(bytes / 1024),
    'JS kB': Math.round(js / 1024),
  });
  await ctx.close();
}
await browser.close();
console.table(rows);
