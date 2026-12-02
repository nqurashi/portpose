#!/usr/bin/env node
/**
 * Rehearsal helper (A10): an editor tab opened before a release switch must keep working.
 * Opens the tool on the active release, runs the given switch command, then loads a photo
 * (lazy face guidance chunk), replaces the background and downloads. Fails on any 4xx/5xx.
 *
 * Usage: node scripts/rehearsal-tab.mjs <site-url> "<switch command>"
 */
import { execSync } from 'node:child_process';
import path from 'node:path';
import { chromium } from '@playwright/test';

const [url, switchCmd] = process.argv.slice(2);
if (!url || !switchCmd) throw new Error('usage: rehearsal-tab.mjs <site-url> "<switch command>"');

const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const page = await browser.newPage({ acceptDownloads: true });
// Deterministic mask for the synthetic fixture (same test seam as e2e/m2.spec.ts).
await page.addInitScript(() => {
  window.__PORTPOSE_E2E_MASK__ = true;
});
const failures = [];
page.on('response', (r) => {
  if (r.status() >= 400) failures.push(`${r.status()} ${r.url()}`);
});

await page.goto(`${url}/create/?format=custom`, { waitUntil: 'networkidle' });
const before = await (await fetch(`${url}/version.json`)).json();
console.log(`tab opened on release built at ${before.builtAt}`);

execSync(switchCmd, { stdio: 'inherit' });
console.log('release switched while the tab stayed open');

await page.getByTestId('file-input').setInputFiles(path.resolve('tests/fixtures/portrait-1200x1600.jpg'));
await page.getByTestId('face-none').or(page.getByTestId('auto-note')).or(page.getByTestId('face-unavailable')).waitFor({ timeout: 60_000 });
if (await page.getByTestId('face-unavailable').isVisible()) failures.push('face guidance failed to load after the switch');
await page.getByTestId('replace-bg').click();
await page.getByTestId('restore-bg').waitFor({ timeout: 60_000 });
await page.getByTestId('to-review').click();
const dl = page.getByTestId('download');
await dl.waitFor({ timeout: 30_000 });
const [download] = await Promise.all([page.waitForEvent('download'), dl.click()]);
console.log(`downloaded ${download.suggestedFilename()} from the old tab`);
await browser.close();

if (failures.length) {
  console.error(`FAIL: ${failures.join('\n')}`);
  process.exit(1);
}
console.log('ok    tab open across deployment kept working');
