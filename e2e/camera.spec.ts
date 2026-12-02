import { expect, test } from '@playwright/test';

// Chrome's fake camera: a generated test pattern, no real device and no permission prompt.
test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['camera'],
});

test.describe('camera input', () => {
  test('computers can take a photo with the webcam and continue in the editor', async ({ page, isMobile }) => {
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
    await page.goto('/create/?format=custom');
    await page.getByTestId('take-photo').click();
    const dlg = page.getByTestId('camera-dialog');
    await expect(dlg.getByTestId('camera-capture')).toBeEnabled();
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId('dropzone')).toBeVisible();
    const live = await page.evaluate(() =>
      Array.from(document.querySelectorAll('video')).some(
        (v) => v.srcObject instanceof MediaStream && v.srcObject.getTracks().some((t) => t.readyState === 'live'),
      ),
    );
    expect(live).toBe(false);
  });

  test('phones offer the native camera input', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile only');
    await page.goto('/create/?format=custom');
    await expect(page.getByTestId('take-photo')).toBeVisible();
    await expect(page.locator('input[type=file][capture]')).toHaveCount(1);
  });
});
