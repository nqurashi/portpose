import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { unlockDownload, useVision } from './helpers';

/**
 * Photo validation policy (owner document, Dec 3 2026): final export is withheld until every
 * required check on the exact final file is met. Synthetic fixtures with deterministic check
 * results; the real-model path is covered in m2.spec.ts (no face: retake, locked).
 */
const FIX = path.resolve(__dirname, '../tests/fixtures');
const load = (page: Page, f = 'portrait-1200x1600.jpg') =>
  page.getByTestId('file-input').setInputFiles(path.join(FIX, f));
const overall = (page: Page) => page.getByTestId('overall-status');

async function toReview(page: Page, format = 'us-passport-2in') {
  await page.goto(`/create/?format=${format}`);
  await load(page);
  await expect(page.getByTestId('editor-canvas')).toBeVisible();
  await page.getByTestId('to-review').click();
}

test.describe('validated download', () => {
  test('AT02: glasses block every export route with retake guidance', async ({
    page,
  }) => {
    // Glasses as in the reference photo PP-CASE-001 (the background case is tested below).
    await useVision(page, 'glasses');
    await toReview(page);
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
    await expect(overall(page)).toContainText('Retake required');
    await expect(page.getByTestId('download-locked')).toBeVisible();
    const checks = page.getByTestId('photo-checks');
    await expect(checks.locator('[data-check="eyewear"]')).toContainText('Remove your glasses and retake');
    await expect(checks.locator('[data-check="eyewear"]')).toContainText('Blocked: fix required');
    // Reflections: the eye check is qualified, never "closed"
    await expect(checks.locator('[data-check="eyesOpen"]')).toContainText('Glasses or reflections prevent');
    await expect(checks.locator('[data-check="eyesOpen"]')).not.toContainText('closed');
    // No confirmation can override the failed check
    await expect(page.getByTestId('review-eyewear')).toHaveCount(0);
    for (const box of await page.locator('[data-testid^="declare-"]').all()) await box.check();
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake');
    await expect(page.getByTestId('download')).toHaveCount(0);
    await expect(page.getByTestId('share')).toHaveCount(0);
    // The preview is a canvas: no saveable image or object URL of the unchecked file
    await expect(page.getByTestId('locked-preview')).toBeVisible();
    await expect(page.getByTestId('final-preview')).toHaveCount(0);
    expect(await page.locator('img[src^="blob:"], a[href^="blob:"]').count()).toBe(0);
  });

  test('Use a new photo scrolls up to the retake confirmation on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await useVision(page, 'glasses');
    await toReview(page);
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByTestId('retake').click();
    const yes = page.getByTestId('confirm-replace');
    await expect(yes).toBeFocused();
    await expect(yes).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await yes.click();
    await expect(page.getByTestId('file-input')).toBeAttached();
  });

  test('background objects alone block with a plain-wall retake instruction', async ({ page }) => {
    await useVision(page, 'background');
    await toReview(page);
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
    await expect(page.getByTestId('photo-checks').locator('[data-check="background"]')).toContainText(
      'Retake against a plain white or off-white wall',
    );
    await expect(page.getByTestId('photo-checks').locator('[data-check="background"]')).toContainText(
      'Passport rules ask for a new photo, not an edited background',
    );
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('AT04: a checker failure shows Could not verify with retry, never a pass', async ({ page }) => {
    await useVision(page, 'error');
    await toReview(page, 'us-visa');
    await expect(overall(page)).toHaveAttribute('data-overall', 'unverified', { timeout: 45_000 });
    await expect(overall(page)).toContainText('Could not verify');
    await expect(page.getByTestId('photo-checks')).toContainText('The photo check could not finish. Please retry.');
    await page.getByTestId('retry-checks').click();
    await expect(overall(page)).toHaveAttribute('data-overall', 'unverified', { timeout: 45_000 });
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('AT13 and uncertain estimates: user review and declarations unlock, shown as user-provided', async ({
    page,
  }) => {
    await useVision(page, 'possible-glasses');
    await toReview(page);
    await expect(overall(page)).toHaveAttribute('data-overall', 'confirm', { timeout: 45_000 });
    const eyewear = page.getByTestId('photo-checks').locator('[data-check="eyewear"]');
    await expect(eyewear).toContainText('Unable to assess reliably');
    for (const box of await page.locator('[data-testid^="declare-"]').all()) await box.check();
    await expect(page.getByTestId('download')).toHaveCount(0);
    await page.getByTestId('review-eyewear').check();
    await expect(eyewear).toContainText('You confirmed this after checking the photo');
    await expect(overall(page)).toHaveAttribute('data-overall', 'passed');
    await expect(overall(page)).toContainText('Required PortPose checks passed. Ready to download.');
    await expect(page.getByTestId('download')).toBeVisible();
    await page.getByTestId('review-eyewear').uncheck();
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('AT07: changing the crop after a pass discards the old file and its reviews', async ({ page }) => {
    await useVision(page, 'possible-glasses');
    await toReview(page);
    await unlockDownload(page);
    await page.getByTestId('release-card').getByText('Required PortPose checks passed').waitFor();
    await page.getByRole('button', { name: 'Adjust framing' }).last().click();
    const canvas = page.getByTestId('editor-canvas');
    await canvas.focus();
    await page.keyboard.press('+');
    await page.getByTestId('to-review').click();
    await expect(overall(page)).toHaveAttribute('data-overall', 'confirm', { timeout: 45_000 });
    // Declarations belong to the photo and profile and are kept; the estimate review is not.
    await expect(page.getByTestId('declarations')).toContainText('3 of 3 confirmed');
    await expect(page.getByTestId('review-eyewear')).not.toBeChecked();
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('AT06 and AT08: a new photo or a new format clears declarations and needs fresh checks', async ({
    page,
  }) => {
    await useVision(page);
    await toReview(page, 'us-visa');
    await unlockDownload(page);
    await page.getByRole('button', { name: /Format/ }).first().click();
    await page.getByTestId('format-option-us-passport-2in').click();
    await page.getByRole('button', { name: 'Continue with this format' }).click();
    await page.getByTestId('to-review').click();
    await expect(overall(page)).toHaveAttribute('data-overall', 'confirm', { timeout: 45_000 });
    await expect(page.getByTestId('declarations')).toContainText('0 of 3 confirmed');
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('AT09: keyboard cannot reach a download while checks are incomplete', async ({ page }) => {
    await useVision(page);
    await toReview(page, 'us-visa');
    await expect(overall(page)).toHaveAttribute('data-overall', 'confirm', { timeout: 45_000 });
    let downloads = 0;
    page.on('download', () => downloads++);
    for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    expect(await page.locator('a[download]').count()).toBe(0);
    expect(downloads).toBe(0);
  });

  test('visa: selecting child cannot unlock a photo with closed eyes', async ({ page }) => {
    await useVision(page, 'eyes-closed');
    await toReview(page, 'us-visa');
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
    await page.getByTestId('child-toggle').check();
    await expect(page.getByTestId('child-note')).toContainText('babies and toddlers included');
    const eyes = page.getByTestId('photo-checks').locator('[data-check="eyesOpen"]');
    await expect(eyes).toContainText('babies and toddlers too');
    await expect(eyes).toContainText('Blocked: fix required');
    for (const box of await page.locator('[data-testid^="declare-"]').all()) await box.check();
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake');
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('passport: the baby exception allows partly open eyes but not closed eyes', async ({ page }) => {
    await useVision(page, 'eyes-partly');
    await toReview(page, 'us-passport-2in');
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
    const toggle = page.getByTestId('child-toggle');
    await expect(page.getByText('This is a photo of a baby', { exact: true })).toBeVisible();
    await toggle.check();
    const eyes = page.getByTestId('photo-checks').locator('[data-check="eyesOpen"]');
    await expect(eyes).toContainText("Baby exception: Passport guidance allows a baby's eyes to be partly open.");
    await unlockDownload(page);
  });

  test('passport: a baby with closed eyes stays blocked', async ({ page }) => {
    await useVision(page, 'eyes-closed');
    await toReview(page, 'us-passport-2in');
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
    await page.getByTestId('child-toggle').check();
    await expect(page.getByTestId('photo-checks').locator('[data-check="eyesOpen"]')).toContainText('not closed');
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake');
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('child exception resolves only the eyes check', async ({ page }) => {
    await useVision(page, 'glasses');
    await toReview(page, 'us-visa');
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake', { timeout: 45_000 });
    await page.getByTestId('child-toggle').check();
    // Glasses still block: an exception for one rule never clears another.
    await expect(overall(page)).toHaveAttribute('data-overall', 'retake');
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('custom files are not locked by photo guidance', async ({ page }) => {
    await useVision(page, 'glasses');
    await toReview(page, 'custom');
    await expect(page.getByTestId('photo-checks')).toContainText('Photo guidance (not required)', {
      timeout: 45_000,
    });
    await expect(page.getByTestId('declarations')).toHaveCount(0);
    await expect(page.getByTestId('download')).toBeVisible();
  });
});
