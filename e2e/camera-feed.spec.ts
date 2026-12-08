import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { useVision } from './helpers';

// A detailed frame (the portrait fixture as an MJPEG feed): the flat test pattern compresses below
// the visa file-size minimum, which would block on the file before any photo check runs.
const FEED = path.join(os.tmpdir(), 'portpose-e2e-camera.mjpeg');
fs.copyFileSync(path.resolve(__dirname, '../tests/fixtures/portrait-1200x1600.jpg'), FEED);

test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${FEED}`,
    ],
  },
  permissions: ['camera'],
});

test.describe('camera input with a photo feed', () => {
  test('camera photos follow the same child eyes rules as uploads', async ({ page, isMobile }) => {
    test.skip(isMobile, 'phones use the native camera through the file input');
    const capture = async (format: string) => {
      await page.goto(`/create/?format=${format}`);
      await page.getByTestId('take-photo').click();
      const dlg = page.getByTestId('camera-dialog');
      await expect(dlg.getByTestId('camera-capture')).toBeEnabled();
      await dlg.getByTestId('camera-capture').click();
      await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 20_000 });
      await page.getByTestId('to-review').click();
      const status = page.getByTestId('overall-status');
      await expect(status).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
      await page.getByTestId('child-toggle').check();
      return page.getByTestId('photo-checks').locator('[data-check="eyesOpen"]');
    };
    await useVision(page, 'eyes-closed');
    // Visa: closed eyes stay blocked with child selected
    await expect(await capture('us-visa')).toContainText('Blocked: fix required');
    await expect(page.getByTestId('overall-status')).toHaveAttribute('data-overall', 'retake');
    await expect(page.getByTestId('download')).toHaveCount(0);
    // Passport: a baby's closed eyes stay blocked too
    await expect(await capture('us-passport-2in')).toContainText('not closed');
    await expect(page.getByTestId('download')).toHaveCount(0);
    // Passport: a baby's partly open eyes are resolved by the exception (later init script wins)
    await useVision(page, 'eyes-partly');
    await expect(await capture('us-passport-2in')).toContainText('Baby exception');
  });
});
