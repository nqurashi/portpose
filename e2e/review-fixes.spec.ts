import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import jpeg from 'jpeg-js';
import { readFrameInfo } from '../src/lib/photo/jpeg';
import { storageSnapshot, trackExternalRequests, unlockDownload, useVision } from './helpers';

/**
 * Regression tests for the December 2026 code and security review. Native async completions
 * (File reads, canvas JPEG encoding) are held and released in a chosen order, so the races
 * are deterministic.
 */

const FIX = path.resolve(__dirname, '../tests/fixtures');

function solidJpeg(r: number, g: number, b: number, w = 900, h = 900): Buffer {
  const data = Buffer.alloc(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i);
  return Buffer.from(jpeg.encode({ data, width: w, height: h }, 90).data);
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b: Buffer) {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** RGBA PNG; `alphaAt` gives each pixel's alpha. */
function rgbaPng(
  w: number,
  h: number,
  rgb: [number, number, number],
  alphaAt: (x: number, y: number) => number,
) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) raw.set([...rgb, alphaAt(x, y)], y * (w * 4 + 1) + 1 + x * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Lets a test hold File reads of files named hold-*, and hold the next canvas JPEG encode. */
async function installHolds(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    let open: () => void = () => undefined;
    const gate = new Promise<void>((r) => (open = r));
    w.__reads = 0;
    w.__readsHeld = 0;
    w.__releaseReads = () => open();
    const readOrig = Blob.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function (this: File) {
      w.__reads = (w.__reads as number) + 1;
      if (this.name.startsWith('hold-')) {
        w.__readsHeld = (w.__readsHeld as number) + 1;
        await gate;
      }
      return readOrig.call(this);
    };
    const held: (() => void)[] = [];
    w.__holdNextEncode = false;
    w.__heldEncodes = () => held.length;
    w.__releaseEncodes = () => held.splice(0).forEach((f) => f());
    const toBlobOrig = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb, ...rest) {
      if (!w.__holdNextEncode) return toBlobOrig.call(this, cb, ...rest);
      w.__holdNextEncode = false;
      return toBlobOrig.call(this, (b) => held.push(() => cb(b)), ...rest);
    };
  });
}

const call = (page: Page, fn: string) =>
  page.evaluate((f) => (window as never as Record<string, () => unknown>)[f]!(), fn);
const flag = (page: Page, name: string, v: unknown) =>
  page.evaluate(([n, val]) => ((window as never as Record<string, unknown>)[n as string] = val), [
    name,
    v,
  ] as const);

async function downloadBytes(page: Page) {
  await unlockDownload(page);
  const dl = page.getByTestId('download');
  const [d] = await Promise.all([page.waitForEvent('download'), dl.click()]);
  return { name: d.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync((await d.path())!)) };
}

function centre(bytes: Uint8Array) {
  const d = jpeg.decode(bytes, { useTArray: true });
  const i = (Math.floor(d.height / 2) * d.width + Math.floor(d.width / 2)) * 4;
  return [d.data[i]!, d.data[i + 1]!, d.data[i + 2]!];
}

test.beforeEach(({ page }) => useVision(page));

test.describe('review fixes', () => {
  test('BUG-02: an earlier photo that finishes late never replaces the latest one', async ({ page }) => {
    await installHolds(page);
    await page.goto('/create/?format=custom');
    const input = page.getByTestId('file-input');
    await input.setInputFiles({
      name: 'hold-red.jpg',
      mimeType: 'image/jpeg',
      buffer: solidJpeg(220, 30, 30),
    });
    await page.waitForFunction(() => (window as never as { __readsHeld: number }).__readsHeld === 1);
    await input.setInputFiles({ name: 'blue.jpg', mimeType: 'image/jpeg', buffer: solidJpeg(20, 40, 220) });
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    await call(page, '__releaseReads');
    await page.waitForTimeout(1_000);
    await page.getByTestId('to-review').click();
    const [r, g, b] = centre((await downloadBytes(page)).bytes);
    expect(b).toBeGreaterThan(180);
    expect(r).toBeLessThan(80);
    expect(g).toBeLessThan(90);
  });

  test('BUG-01: an obsolete export never replaces the current download', async ({ page }) => {
    await installHolds(page);
    await page.goto('/create/?format=us-passport-2in');
    await page.getByTestId('file-input').setInputFiles(path.join(FIX, 'portrait-1200x1600.jpg'));
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    await flag(page, '__holdNextEncode', true);
    await page.getByTestId('to-review').click();
    await page.waitForFunction(
      () => (window as never as { __heldEncodes: () => number }).__heldEncodes() === 1,
    );
    // Switch to a Custom copy while the passport export is still encoding.
    await page.getByRole('button', { name: 'Adjust framing' }).click();
    await page.getByTestId('make-custom-copy').click();
    await expect(page.getByTestId('mode-bar')).toContainText('Custom');
    await page.getByTestId('to-review').click();
    await expect(page.getByTestId('download')).toBeVisible({ timeout: 30_000 });
    await call(page, '__releaseEncodes');
    await page.waitForTimeout(1_500);
    const { name, bytes } = await downloadBytes(page);
    expect(name).toBe('portpose-custom-600x600.jpg');
    expect(readFrameInfo(bytes)).toMatchObject({ width: 600, height: 600 });
    await expect(page.getByTestId('mode-bar')).toContainText('Custom');
  });

  test('BUG-05: an oversized file is rejected before it is read', async ({ page }) => {
    await installHolds(page);
    await page.goto('/create/?format=us-visa');
    await page.getByTestId('file-input').setInputFiles({
      name: 'big.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.alloc(21 * 1024 * 1024, 0xff),
    });
    await expect(page.getByText('That file is larger than 20 MB.')).toBeVisible();
    expect(await page.evaluate(() => (window as never as { __reads: number }).__reads)).toBe(0);
  });

  test('BUG-07: partially transparent pixels (alpha 250) are blocked', async ({ page }) => {
    await page.goto('/create/?format=us-passport-2in');
    await page.getByTestId('file-input').setInputFiles({
      name: 'alpha250.png',
      mimeType: 'image/png',
      buffer: rgbaPng(600, 600, [255, 255, 255], () => 250),
    });
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    await page.getByTestId('to-review').click();
    await expect(page.getByText('Part of the selected area is transparent.')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('BUG-03: white background replacement cannot hide source transparency', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __PORTPOSE_E2E_MASK__: boolean }).__PORTPOSE_E2E_MASK__ = true;
    });
    await page.goto('/create/?format=custom');
    await page.getByTestId('file-input').setInputFiles({
      name: 'hole.png',
      mimeType: 'image/png',
      buffer: rgbaPng(600, 600, [120, 80, 40], (x, y) =>
        Math.abs(x - 300) < 20 && Math.abs(y - 300) < 20 ? 0 : 255,
      ),
    });
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    await page.getByTestId('replace-bg').click();
    await expect(page.getByTestId('mode-bar')).toContainText('background replaced', { timeout: 30_000 });
    await page.getByTestId('to-review').click();
    await expect(page.getByText('Part of the selected area is transparent.')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('BUG-03: an opaque photo still exports with a white background', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __PORTPOSE_E2E_MASK__: boolean }).__PORTPOSE_E2E_MASK__ = true;
    });
    await page.goto('/create/?format=custom');
    await page.getByTestId('file-input').setInputFiles(path.join(FIX, 'portrait-1200x1600.jpg'));
    await page.getByTestId('replace-bg').click();
    await expect(page.getByTestId('mode-bar')).toContainText('background replaced', { timeout: 30_000 });
    await page.getByTestId('to-review').click();
    expect((await downloadBytes(page)).name).toBe('portpose-custom-white-background-600x600.jpg');
  });

  test('PRIV-GAP-01: no request carries photo data, even to PortPose itself', async ({ page, baseURL }) => {
    const marker = 'PRIVMARK7Q';
    const flagged = trackExternalRequests(page, baseURL!, [marker]);
    await page.addInitScript(() => {
      (window as unknown as { __PORTPOSE_E2E_MASK__: boolean }).__PORTPOSE_E2E_MASK__ = true;
    });
    await page.goto('/create/?format=custom');
    await page
      .getByTestId('file-input')
      .setInputFiles({ name: `${marker}.jpg`, mimeType: 'image/jpeg', buffer: solidJpeg(200, 180, 160) });
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    await page.getByTestId('replace-bg').click();
    await expect(page.getByTestId('mode-bar')).toContainText('background replaced', { timeout: 30_000 });
    await page.getByTestId('to-review').click();
    await downloadBytes(page);
    await page.getByTestId('restore-bg-review').click();
    await downloadBytes(page);
    expect(flagged).toEqual([]);
    expect(await storageSnapshot(page)).toEqual({ local: 0, session: 0, idb: [], caches: [] });
  });
});
