import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { hasExif, readFrameInfo, readJfifDensity } from '../src/lib/photo/jpeg';
import { storageSnapshot, trackExternalRequests, unlockDownload, useVision } from './helpers';

const FIX = path.resolve(__dirname, '../tests/fixtures');

async function loadPhoto(page: Page, file: string) {
  await page.getByTestId('file-input').setInputFiles(path.join(FIX, file));
}

async function downloadFinal(page: Page) {
  await page.getByTestId('to-review').click();
  await unlockDownload(page);
  const dl = page.getByTestId('download');
  const [download] = await Promise.all([page.waitForEvent('download'), dl.click()]);
  const p = await download.path();
  return { name: download.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync(p!)) };
}

test.beforeEach(({ page }) => useVision(page));

test.describe('photo tool', () => {
  test('U.S. visa: 600x600 JPEG within 54,000..240,000 bytes, metadata removed', async ({
    page,
    baseURL,
  }) => {
    const external = trackExternalRequests(page, baseURL!);
    await page.goto('/create/?format=us-visa');
    await expect(page.getByTestId('mode-bar')).toContainText('U.S. visa');
    await loadPhoto(page, 'portrait-1200x1600.jpg');
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    await expect(page.getByTestId('guides')).toBeVisible();
    const { name, bytes } = await downloadFinal(page);
    expect(name).toBe('portpose-us-visa-600x600.jpg');
    expect(readFrameInfo(bytes)).toMatchObject({ width: 600, height: 600 });
    expect(bytes.length).toBeLessThanOrEqual(240000);
    expect(bytes.length).toBeGreaterThanOrEqual(54000);
    expect(hasExif(bytes)).toBe(false);
    const d = jpeg.decode(bytes, { useTArray: true });
    expect([d.width, d.height]).toEqual([600, 600]);
    await expect(page.getByTestId('exact-checks-list')).not.toContainText('Blocked');
    await expect(page.getByTestId('scope-notice')).toBeVisible();
    // privacy: nothing left the device, nothing stored
    expect(external).toEqual([]);
    expect(await storageSnapshot(page)).toEqual({ local: 0, session: 0, idb: [], caches: [] });
  });

  test('U.S. passport: 600x600 at 300 ppi with the image-file-only label', async ({ page }) => {
    await page.goto('/create/?format=us-passport-2in');
    await loadPhoto(page, 'portrait-800.png');
    const { name, bytes } = await downloadFinal(page);
    expect(name).toBe('portpose-us-passport-2x2in-600x600.jpg');
    expect(readFrameInfo(bytes)).toMatchObject({ width: 600, height: 600 });
    expect(readJfifDensity(bytes)).toEqual({ units: 1, x: 300, y: 300 });
    await expect(page.getByTestId('scope-notice')).toContainText(
      'PortPose supplies an image file only; printing and application services are not provided.',
    );
  });

  test('Custom: user size 413x531, proportional crop', async ({ page }) => {
    await page.goto('/create/?format=custom');
    await page.getByRole('button', { name: /Change format/ }).click();
    await page.getByLabel('Width (px)').fill('413');
    await page.getByLabel('Height (px)').fill('531');
    await expect(page.getByTestId('scope-notice')).toHaveText('No government requirements applied.');
    await page.getByRole('button', { name: 'Continue' }).click();
    await loadPhoto(page, 'portrait-1200x1600.jpg');
    await expect(page.getByTestId('mode-bar')).toContainText('413 x 531 px');
    const { name, bytes } = await downloadFinal(page);
    expect(name).toBe('portpose-custom-413x531.jpg');
    expect(readFrameInfo(bytes)).toMatchObject({ width: 413, height: 531 });
  });

  test('custom size validation blocks invalid values', async ({ page }) => {
    await page.goto('/create/');
    await page.getByTestId('format-option-custom').click();
    await page.getByLabel('Width (px)').fill('5000');
    await expect(page.locator('#custom-size-help')).toContainText('at most 4,096');
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  test('EXIF orientation is applied exactly once', async ({ page }) => {
    // Compare pure orientation handling: disable face auto-positioning for this test.
    await page.route('**/mediapipe/**', (r) => r.abort());
    await page.goto('/create/?format=us-visa');
    await loadPhoto(page, 'portrait-1200x1600.jpg');
    const upright = await downloadFinal(page);
    await page.getByRole('button', { name: 'Choose another photo' }).last().click();
    await page.getByRole('button', { name: 'Yes, choose another photo' }).click();
    await loadPhoto(page, 'portrait-exif6.jpg');
    const rotated = await downloadFinal(page);
    const a = jpeg.decode(upright.bytes, { useTArray: true }).data;
    const b = jpeg.decode(rotated.bytes, { useTArray: true }).data;
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i]! - b[i]!);
    expect(diff / (a.length / 4)).toBeLessThan(12);
  });

  test('keyboard framing changes the output', async ({ page }) => {
    await page.route('**/mediapipe/**', (r) => r.abort());
    await page.goto('/create/?format=us-visa');
    await loadPhoto(page, 'portrait-1200x1600.jpg');
    const area = page.getByTestId('editor-canvas');
    await area.focus();
    const before = await page.getByTestId('slider-zoom').inputValue();
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await expect(page.getByTestId('slider-zoom')).not.toHaveValue(before);
    await page.keyboard.press(']');
    await expect(page.getByTestId('slider-straighten')).toHaveValue('0.5');
  });

  test('portrait photo can be dragged sideways at 100 % (zoom assist, no blank area)', async ({ page }) => {
    await page.route('**/mediapipe/**', (r) => r.abort());
    await page.goto('/create/?format=us-visa');
    await loadPhoto(page, 'portrait-1200x1600.jpg');
    const area = page.getByTestId('editor-canvas');
    await expect(area).toBeVisible();
    const zoom = page.getByTestId('slider-zoom');
    await expect(zoom).toHaveValue('1');
    const box = (await area.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    // vertical move fits without zooming
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy + 15, { steps: 5 });
    await page.mouse.up();
    await expect(zoom).toHaveValue('1');
    // sideways move zooms in just enough and the photo follows
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - box.width * 0.1, cy, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => Number(await zoom.inputValue())).toBeGreaterThan(1.1);
    await expect.poll(async () => Number(await zoom.inputValue())).toBeLessThan(1.4);
    // the framed preview has no blank (white) columns at the edges
    const edgeWhite = await page.evaluate(() => {
      const c = document.querySelector('[data-testid="editor-canvas"] canvas') as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(c.width - 2, 0, 2, c.height).data;
      let white = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i]! > 250 && d[i + 1]! > 250 && d[i + 2]! > 250) white++;
      return white / (d.length / 4);
    });
    expect(edgeWhite).toBeLessThan(0.5);
    // export still works
    const { bytes } = await downloadFinal(page);
    expect(readFrameInfo(bytes)).toMatchObject({ width: 600, height: 600 });
  });

  for (const [file, msg] of [
    ['image.svg', 'accepts JPEG and PNG'],
    ['corrupt.jpg', 'could not be read'],
    ['tiny-60.jpg', 'too small'],
  ] as const) {
    test(`rejects ${file} with a useful message and stays usable`, async ({ page }) => {
      await page.goto('/create/?format=us-visa');
      await loadPhoto(page, file);
      await expect(page.getByTestId('photo-error')).toContainText(msg);
      await loadPhoto(page, 'portrait-1200x1600.jpg');
      await expect(page.getByTestId('editor-canvas')).toBeVisible();
    });
  }

  test('transparent PNG inside the crop is blocked, not filled', async ({ page }) => {
    await page.goto('/create/?format=custom');
    await loadPhoto(page, 'transparent-top.png');
    await page.getByTestId('to-review').click();
    await expect(page.getByTestId('export-error')).toContainText('transparent');
    await expect(page.getByTestId('download')).toHaveCount(0);
    // Labelled as blocked, with a fix hint instead of a retry that would fail the same way.
    await expect(page.getByTestId('export-blocked')).toContainText('Blocked: fix required');
    await expect(page.getByTestId('export-fix-hint')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  });

  test('visa export explains when the minimum size cannot be reached', async ({ page }) => {
    await page.goto('/create/?format=us-visa');
    await loadPhoto(page, 'flat-1000.jpg');
    await page.getByTestId('to-review').click();
    await expect(page.getByTestId('export-error')).toContainText('minimum file size');
    await expect(page.getByTestId('download')).toHaveCount(0);
    // Labelled as blocked, with a fix hint instead of a retry that would fail the same way.
    await expect(page.getByTestId('export-blocked')).toContainText('Blocked: fix required');
    await expect(page.getByTestId('export-fix-hint')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  });

  test('editor and review fit a 320 px phone without horizontal scroll', async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: 320, height: 640 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await ctx.newPage();
    await useVision(page);
    await page.goto('/create/?format=us-visa');
    await loadPhoto(page, 'portrait-1200x1600.jpg');
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    const width = () =>
      page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth] as [number, number]);
    let [sw, iw] = await width();
    expect(sw).toBeLessThanOrEqual(iw);
    expect(iw).toBe(320);
    await expect(page.getByTestId('to-review')).toBeInViewport();
    await page.getByTestId('to-review').click();
    await unlockDownload(page);
    [sw, iw] = await width();
    expect(sw).toBeLessThanOrEqual(iw);
    await ctx.close();
  });

  test('changing format resets to the U.S. rules and keeps the photo', async ({ page }) => {
    await page.goto('/create/?format=us-visa');
    await loadPhoto(page, 'portrait-1200x1600.jpg');
    await page
      .getByRole('button', { name: /Format/ })
      .first()
      .click();
    await page.getByTestId('format-option-us-passport-2in').click();
    await page.getByRole('button', { name: 'Continue with this format' }).click();
    await expect(page.getByTestId('mode-bar')).toContainText('U.S. passport');
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
  });
});
