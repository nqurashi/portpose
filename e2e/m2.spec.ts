import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { storageSnapshot, trackExternalRequests, unlockDownload, useVision } from './helpers';

const FIX = path.resolve(__dirname, '../tests/fixtures');
const load = (page: Page, f: string) => page.getByTestId('file-input').setInputFiles(path.join(FIX, f));

async function download(page: Page) {
  await unlockDownload(page);
  const dl = page.getByTestId('download');
  const [d] = await Promise.all([page.waitForEvent('download'), dl.click()]);
  return d.suggestedFilename();
}

const useTestMask = (page: Page) =>
  page.addInitScript(() => {
    (window as unknown as { __PORTPOSE_E2E_MASK__: boolean }).__PORTPOSE_E2E_MASK__ = true;
  });

test.describe('M2: face guidance, checks, background, referral', () => {
  test('models load locally with no external requests or storage', async ({ page, baseURL }) => {
    const external = trackExternalRequests(page, baseURL!);
    await page.goto('/create/?format=us-visa');
    await load(page, 'portrait-1200x1600.jpg');
    // Face guidance resolves (synthetic image has no real face) without blocking the editor.
    await expect(page.getByTestId('face-none').or(page.getByTestId('auto-note'))).toBeVisible({
      timeout: 45_000,
    });
    await expect(page.getByTestId('live-findings')).toBeVisible();
    await page.getByTestId('to-review').click();
    // The real models check the final file: this synthetic drawing is not a valid photo, so retake.
    const status = page.getByTestId('overall-status');
    await expect(status).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
    await expect(page.locator('[data-testid="photo-checks"] [data-status="blocked"]').first()).toBeVisible();
    await expect(page.getByTestId('download')).toHaveCount(0);
    await expect(page.getByTestId('locked-preview')).toBeVisible();
    await expect(page.getByTestId('final-preview')).toHaveCount(0);
    expect(external).toEqual([]);
    expect(await storageSnapshot(page)).toEqual({ local: 0, session: 0, idb: [], caches: [] });
  });

  test('model failure keeps the full manual workflow (A4)', async ({ page }) => {
    await page.route('**/mediapipe/**', (r) => r.abort());
    await page.goto('/create/?format=custom');
    await load(page, 'portrait-1200x1600.jpg');
    await expect(page.getByTestId('face-unavailable')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('replace-bg').click();
    await expect(page.getByTestId('bg-error')).toContainText('could not run on this device');
    await expect(page.getByTestId('mode-bar')).toContainText('Original background');
    await page.getByTestId('to-review').click();
    // Custom files are guidance only: a model failure is reported but does not lock download.
    await expect(page.getByTestId('photo-checks')).toContainText('Unable to assess reliably', { timeout: 45_000 });
    expect(await download(page)).toBe('portpose-custom-600x600.jpg');
  });

  test('U.S. profile offers a custom copy; edited background never exports under U.S. (A12)', async ({
    page,
  }) => {
    await useTestMask(page);
    await useVision(page);
    await page.goto('/create/?format=us-passport-2in');
    await load(page, 'portrait-1200x1600.jpg');
    await expect(page.getByTestId('bg-tool')).toContainText('Need a white background?');
    await expect(page.getByTestId('replace-bg')).toHaveCount(0);
    await page.getByTestId('make-custom-copy').click();
    await expect(page.getByTestId('mode-bar')).toContainText('Custom');
    await expect(page.getByTestId('mode-bar')).toContainText('600 x 600 px');
    await page.getByTestId('replace-bg').click();
    const replaced = page.getByTestId('restore-bg');
    await expect(replaced).toBeVisible({ timeout: 45_000 });
    {
      await expect(page.getByTestId('edited-badge')).toBeVisible();
      await page.getByTestId('to-review').click();
      await expect(page.getByTestId('edited-label')).toBeVisible();
      await expect(page.getByTestId('compare')).toBeVisible();
      expect(await download(page)).toBe('portpose-custom-white-background-600x600.jpg');
      // Back to a U.S. profile: original background restored, fresh review.
      await page
        .getByRole('button', { name: /Format/ })
        .first()
        .click();
      await page.getByTestId('format-option-us-passport-2in').click();
      await page.getByRole('button', { name: 'Continue with this format' }).click();
      await expect(page.getByTestId('edited-badge')).toHaveCount(0);
      await expect(page.getByTestId('mode-bar')).toContainText('Original background');
      await page.getByTestId('to-review').click();
      await expect(page.getByTestId('edited-label')).toHaveCount(0);
      expect(await download(page)).toBe('portpose-us-passport-2x2in-600x600.jpg');
    }
  });

  test('restore original background discards the mask', async ({ page }) => {
    await useTestMask(page);
    await page.goto('/create/?format=custom');
    await load(page, 'portrait-1200x1600.jpg');
    await page.getByTestId('replace-bg').click();
    const replaced = page.getByTestId('restore-bg');
    await expect(replaced).toBeVisible({ timeout: 45_000 });
    await replaced.click();
    await expect(page.getByTestId('mode-bar')).toContainText('Original background');
    await page.getByTestId('to-review').click();
    expect(await download(page)).toBe('portpose-custom-600x600.jpg');
  });

  test('declarations are required, child note and result referral', async ({ page }) => {
    await useVision(page);
    await page.goto('/create/?format=us-visa');
    await load(page, 'portrait-1200x1600.jpg');
    await page.getByTestId('to-review').click();
    const list = page.getByTestId('declarations');
    await expect(list).toContainText('Your confirmations (provided by you)', { timeout: 45_000 });
    await expect(list).toContainText('0 of 3 confirmed');
    await expect(page.getByTestId('overall-status')).toHaveAttribute('data-overall', 'confirm');
    await expect(page.getByTestId('download')).toHaveCount(0);
    await list.getByRole('checkbox').first().check();
    await expect(list).toContainText('1 of 3 confirmed');
    await expect(page.getByTestId('download')).toHaveCount(0);
    await page.getByTestId('child-toggle').check();
    await expect(page.getByTestId('child-note')).toContainText('photographed alone');
    await download(page);
    const ad = page.getByTestId('result-ad');
    await expect(ad).toContainText('Advertisement: F1VisaExperts.com');
    const href = new URL((await ad.getByRole('link').getAttribute('href'))!);
    expect(href.searchParams.get('utm_content')).toBe('photo_result');
    expect([...href.searchParams.keys()].sort()).toEqual([
      'utm_campaign',
      'utm_content',
      'utm_medium',
      'utm_source',
    ]);
  });

  test('cancelling background replacement keeps the original (A12)', async ({ page }) => {
    // Hold the segmenter model so the job is still running when the user cancels.
    let release: () => void = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/selfie_segmenter-*.tflite', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/create/?format=custom');
    await load(page, 'portrait-1200x1600.jpg');
    await page.getByTestId('replace-bg').click();
    const cancel = page.getByTestId('bg-tool').getByRole('button', { name: 'Cancel' });
    await expect(cancel).toBeVisible();
    await cancel.click();
    const modelLoaded = page.waitForResponse('**/selfie_segmenter-*.tflite');
    release();
    await modelLoaded;
    await page.waitForTimeout(3_000);
    // A job that ignored the cancel would finish later with a result or an error
    // ("no person" on this synthetic fixture). Neither may appear.
    await expect(page.getByTestId('bg-error')).toHaveCount(0);
    await expect(page.getByTestId('restore-bg')).toHaveCount(0);
    await expect(page.getByTestId('edited-badge')).toHaveCount(0);
    await expect(page.getByTestId('mode-bar')).toContainText('Original background');
    await page.getByTestId('to-review').click();
    expect(await download(page)).toBe('portpose-custom-600x600.jpg');
  });

  test('real segmenter on an image without a person reports a useful message', async ({ page }) => {
    await page.goto('/create/?format=custom');
    await load(page, 'flat-1000.jpg');
    await page.getByTestId('replace-bg').click();
    await expect(page.getByTestId('bg-error')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('mode-bar')).toContainText('Original background');
  });

  test('never shows approval language', async ({ page }) => {
    await useVision(page);
    await page.goto('/create/?format=us-visa');
    await load(page, 'portrait-1200x1600.jpg');
    await page.getByTestId('to-review').click();
    await unlockDownload(page);
    const text = (await page.locator('main').innerText()).toLowerCase();
    for (const banned of ['approved', 'guaranteed', 'compliant', 'all checks passed', 'score']) {
      expect(text).not.toContain(banned);
    }
  });
});
