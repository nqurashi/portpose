import { expect, test } from '@playwright/test';

// Chrome's fake camera: a generated test pattern, no real device and no permission prompt.
test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['camera'],
});

test.describe('camera input', () => {
  test('computers can take a photo with the webcam and continue in the editor', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'phones use the native camera through the file input');
    await page.goto('/create/?format=custom');
    const take = page.getByTestId('take-photo');
    await expect(take).toBeVisible();
    await take.click();
    const dlg = page.getByTestId('camera-dialog');
    await expect(dlg).toBeVisible();
    const capture = dlg.getByTestId('camera-capture');
    await expect(capture).toBeEnabled();
    await capture.click();
    await expect(dlg).toBeHidden();
    // The captured frame opens in the adjust step like a chosen file.
    await expect(page.getByTestId('mode-bar')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#adjust-title')).toHaveCount(1);
  });

  test('closing the camera stops it and returns to the photo step', async ({ page, isMobile }) => {
    test.skip(isMobile, 'phones use the native camera through the file input');
    // Keep a reference to every stream the page opens, so a stream detached from the DOM
    // would still be caught if it were left running.
    await page.addInitScript(() => {
      const w = window as unknown as { __streams: MediaStream[] };
      w.__streams = [];
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => {
        const s = await orig(c);
        w.__streams.push(s);
        return s;
      };
    });
    await page.goto('/create/?format=custom');
    await page.getByTestId('take-photo').click();
    const dlg = page.getByTestId('camera-dialog');
    await expect(dlg.getByTestId('camera-capture')).toBeEnabled();
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId('dropzone')).toBeVisible();
    const live = await page.evaluate(() =>
      Array.from(document.querySelectorAll('video')).some(
        (v) =>
          v.srcObject instanceof MediaStream && v.srcObject.getTracks().some((t) => t.readyState === 'live'),
      ),
    );
    expect(live).toBe(false);
    const tracks = await page.evaluate(() =>
      (window as unknown as { __streams: MediaStream[] }).__streams.flatMap((s) =>
        s.getTracks().map((t) => t.readyState),
      ),
    );
    expect(tracks.length).toBeGreaterThan(0);
    expect(tracks.every((t) => t === 'ended')).toBe(true);
  });

  test('cancelling while a capture is still encoding does not load that frame', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'phones use the native camera through the file input');
    await page.addInitScript(() => {
      const w = window as unknown as { __held: (() => void)[] };
      w.__held = [];
      const orig = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (cb, ...rest) {
        return orig.call(this, (b) => w.__held.push(() => cb(b)), ...rest);
      };
    });
    await page.goto('/create/?format=custom');
    await page.getByTestId('take-photo').click();
    const dlg = page.getByTestId('camera-dialog');
    const capture = dlg.getByTestId('camera-capture');
    await expect(capture).toBeEnabled();
    await capture.click();
    await page.waitForFunction(() => (window as unknown as { __held: unknown[] }).__held.length === 1);
    // A second click while encoding is ignored.
    await expect(capture).toBeDisabled();
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    await expect(dlg).toBeHidden();
    await page.evaluate(() =>
      (window as unknown as { __held: (() => void)[] }).__held.splice(0).forEach((f) => f()),
    );
    await page.waitForTimeout(1_000);
    await expect(page.getByTestId('dropzone')).toBeVisible();
    await expect(page.locator('#adjust-title')).toHaveCount(0);
  });

  test('phones offer the native camera input', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile only');
    await page.goto('/create/?format=custom');
    await expect(page.getByTestId('take-photo')).toBeVisible();
    await expect(page.locator('input[type=file][capture]')).toHaveCount(1);
  });
});
