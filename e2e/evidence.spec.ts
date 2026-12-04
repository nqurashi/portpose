import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { readFacts, verifyOutput } from '../src/lib/photo/verify';
import { getProfile } from '../src/lib/profiles';
import { unlockDownload, useVision } from './helpers';

/**
 * Release evidence (A1, A2, A12): downloads every mode from the synthetic fixture, decodes the
 * file independently and records its properties in docs/acceptance/outputs.json.
 * Runs only with EVIDENCE=1 (desktop project) so normal e2e runs never write files.
 */
const FIX = path.resolve(__dirname, '../tests/fixtures');
const OUT = path.resolve(__dirname, '../docs/acceptance/outputs.json');

test.skip(!process.env.EVIDENCE, 'set EVIDENCE=1 to record release evidence');

async function grab(page: Page) {
  await page.getByTestId('to-review').click();
  await unlockDownload(page);
  const dl = page.getByTestId('download');
  const [d] = await Promise.all([page.waitForEvent('download'), dl.click()]);
  return { name: d.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync((await d.path())!)) };
}

test('record representative outputs', async ({ page, isMobile }) => {
  test.skip(isMobile, 'recorded once on desktop');
  await useVision(page);
  await page.addInitScript(() => {
    (window as unknown as { __PORTPOSE_E2E_MASK__: boolean }).__PORTPOSE_E2E_MASK__ = true;
  });
  const cases = [
    { mode: 'us-visa', fixture: 'portrait-1200x1600.jpg', w: 600, h: 600, bg: false },
    { mode: 'us-passport-2in', fixture: 'portrait-1200x1600.jpg', w: 600, h: 600, bg: false },
    { mode: 'custom', fixture: 'portrait-1200x1600.jpg', w: 600, h: 600, bg: false },
    { mode: 'custom', fixture: 'portrait-1200x1600.jpg', w: 600, h: 600, bg: true },
    { mode: 'custom', fixture: 'portrait-exif6.jpg', w: 600, h: 600, bg: false },
  ] as const;
  const rows = [];
  for (const c of cases) {
    await page.goto(`/create/?format=${c.mode}`);
    await page.getByTestId('file-input').setInputFiles(path.join(FIX, c.fixture));
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    if (c.bg) {
      await page.getByTestId('replace-bg').click();
      await expect(page.getByTestId('restore-bg')).toBeVisible({ timeout: 45_000 });
    }
    const { name, bytes } = await grab(page);
    const decoded = jpeg.decode(bytes, { useTArray: true });
    const { facts, checks, blocked } = verifyOutput(bytes, getProfile(c.mode), { widthPx: c.w, heightPx: c.h }, true);
    expect(blocked).toBe(false);
    expect([decoded.width, decoded.height]).toEqual([c.w, c.h]);
    rows.push({
      mode: c.mode,
      fixture: c.fixture,
      backgroundReplaced: c.bg,
      file: name,
      widthPx: decoded.width,
      heightPx: decoded.height,
      bytes: facts.bytes,
      compressionRatio: facts.compressionRatio && Number(facts.compressionRatio.toFixed(2)),
      densityPpi: facts.densityPpi,
      jfifUnits: facts.densityUnits,
      exifPresent: readFacts(bytes).hasExif,
      checks: Object.fromEntries(checks.map((k) => [k.id, k.status])),
    });
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(
    OUT,
    `${JSON.stringify({ recordedAt: new Date().toISOString(), browser: page.context().browser()?.version(), rows }, null, 2)}\n`,
  );
});
