import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import path from 'node:path';
import { unlockDownload, useVision } from './helpers';

/**
 * A8: controls and findings are accessible. Axe on every tool state (not just page loads),
 * keyboard-only operation, touch target sizes, text (not colour only) for every status,
 * and layout at 200 % text size.
 */
const FIX = path.resolve(__dirname, '../tests/fixtures');
const load = (page: Page, f: string) => page.getByTestId('file-input').setInputFiles(path.join(FIX, f));

async function axe(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(r.violations.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target).join(',')}`)).toEqual([]);
}

const useTestMask = (page: Page) =>
  page.addInitScript(() => {
    (window as unknown as { __PORTPOSE_E2E_MASK__: boolean }).__PORTPOSE_E2E_MASK__ = true;
  });

test.describe('A8 accessibility', () => {
  test('axe passes on every tool state', async ({ page }) => {
    await useTestMask(page);
    await page.goto('/create/');
    await axe(page, 'format step');
    await page.getByTestId('format-option-custom').click();
    await page.getByLabel('Width (px)').fill('5000');
    await axe(page, 'custom size error');
    await page.getByLabel('Width (px)').fill('600');
    await page.getByRole('button', { name: 'Continue' }).click();
    await axe(page, 'photo step');
    await load(page, 'image.svg');
    await expect(page.getByRole('alert').filter({ hasText: /./ }).first()).toBeVisible();
    await axe(page, 'input error');
    await load(page, 'portrait-1200x1600.jpg');
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    await expect(page.getByTestId('face-none').or(page.getByTestId('auto-note'))).toBeVisible({ timeout: 45_000 });
    await axe(page, 'adjust step');
    await page.getByTestId('replace-bg').click();
    await expect(page.getByTestId('restore-bg')).toBeVisible({ timeout: 45_000 });
    await axe(page, 'background replaced');
    await page.getByTestId('to-review').click();
    await expect(page.getByTestId('download')).toBeVisible({ timeout: 30_000 });
    await axe(page, 'custom review with compare');
  });

  test('axe passes on the locked U.S. review when the models cannot load', async ({ page }) => {
    await page.route('**/mediapipe/**', (r) => r.abort());
    await page.goto('/create/?format=us-passport-2in');
    await load(page, 'portrait-1200x1600.jpg');
    await expect(page.getByTestId('face-unavailable')).toBeVisible({ timeout: 30_000 });
    await axe(page, 'model unavailable');
    await page.getByTestId('to-review').click();
    await expect(page.getByTestId('overall-status')).toHaveAttribute('data-overall', 'unverified', {
      timeout: 45_000,
    });
    await expect(page.getByTestId('retry-checks')).toBeVisible();
    await expect(page.getByTestId('download')).toHaveCount(0);
    await page.getByTestId('child-toggle').check();
    await page.getByTestId('declarations').getByRole('checkbox').first().check();
    await axe(page, 'U.S. review, could not verify');
  });

  test('axe passes on the U.S. review step with declarations, child note and result invite', async ({ page }) => {
    await useVision(page, 'possible-glasses');
    await page.goto('/create/?format=us-passport-2in');
    await load(page, 'portrait-1200x1600.jpg');
    await page.getByTestId('to-review').click();
    await expect(page.getByTestId('overall-status')).toHaveAttribute('data-overall', 'confirm', {
      timeout: 45_000,
    });
    await axe(page, 'U.S. review, confirmation needed');
    await page.getByTestId('child-toggle').check();
    await unlockDownload(page);
    const dl = page.getByTestId('download');
    await Promise.all([page.waitForEvent('download'), dl.click()]);
    await expect(page.getByTestId('result-ad')).toBeVisible();
    await axe(page, 'U.S. review after download');
  });

  test('mobile menu is accessible', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'menu button only on phones');
    await page.goto('/');
    const btn = page.getByRole('button', { name: 'Open menu' });
    await btn.click();
    await axe(page, 'menu open');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
  });

  test('keyboard only: choose a format, adjust and download', async ({ page, isMobile }) => {
    await useVision(page);
    test.skip(isMobile, 'keyboard flow is checked on desktop');
    await page.goto('/create/');
    // Skip link is the first focus stop and moves focus to the main content.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);

    await page.getByTestId('format-option-us-visa').focus();
    await page.keyboard.press('Enter');
    const cont = page.getByRole('button', { name: /Continue/ }).first();
    await cont.focus();
    await page.keyboard.press('Enter');
    // The native file picker cannot be driven; the input itself must be keyboard reachable.
    await expect(page.getByTestId('file-input')).toBeAttached();
    await load(page, 'portrait-1200x1600.jpg');
    const canvas = page.getByTestId('editor-canvas');
    await expect(canvas).toBeVisible();
    await canvas.focus();
    await expect(canvas).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('+');
    const review = page.getByTestId('to-review');
    await review.focus();
    await page.keyboard.press('Enter');
    const status = page.getByTestId('overall-status');
    await expect(status).toHaveAttribute('data-overall', 'confirm', { timeout: 45_000 });
    for (const box of await page.locator('[data-testid^="declare-"]').all()) {
      await box.focus();
      await page.keyboard.press('Space');
    }
    const dl = page.getByTestId('download');
    await expect(dl).toBeVisible({ timeout: 30_000 });
    await dl.focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
    expect(download.suggestedFilename()).toBe('portpose-us-visa-600x600.jpg');
  });

  test('focus is always visible', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard focus is checked on desktop');
    await page.goto('/');
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      const outline = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return 'none';
        const s = getComputedStyle(el);
        return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 ? 'ok' : `${el.tagName}:${s.outlineStyle}`;
      });
      expect(outline, `tab stop ${i + 1}`).toBe('ok');
    }
  });

  test('touch targets: buttons at least 44 px, other controls at least 24 px', async ({ page, isMobile }) => {
    await useVision(page);
    test.skip(!isMobile, 'touch targets are checked on the phone profile');
    await page.goto('/create/?format=us-visa');
    await load(page, 'portrait-1200x1600.jpg');
    await expect(page.getByTestId('editor-canvas')).toBeVisible();
    const pages = [
      ['adjust', page],
      ['review', page],
    ] as const;
    for (const [label] of pages) {
      if (label === 'review') {
        await page.getByTestId('to-review').click();
        await unlockDownload(page);
      }
      const small = await page.evaluate(() => {
        const out: string[] = [];
        const inProse = (el: Element) => !!el.closest('p, li p, .prose');
        for (const el of document.querySelectorAll<HTMLElement>(
          'main button, main a[href], main input:not([type=hidden]), main select, main [role=button], header button, header a[href]',
        )) {
          const r = el.getBoundingClientRect();
          const st = getComputedStyle(el);
          if (r.width === 0 || r.height === 0 || st.visibility === 'hidden') continue;
          // Checkboxes and visually hidden inputs are operated through their (large) label.
          if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio' || r.width <= 1 || st.opacity === '0')) {
            const lab = el.labels?.[0]?.getBoundingClientRect();
            if (lab && lab.height >= 24) continue;
          }
          if (el.tagName === 'A' && inProse(el)) continue; // inline text links are exempt (WCAG 2.5.8)
          const min = el.tagName === 'BUTTON' || el.classList.contains('btn') ? 44 : 24;
          if (r.height < min - 0.5 || r.width < 24 - 0.5) {
            out.push(`${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
          }
        }
        return out;
      });
      expect(small, label).toEqual([]);
    }
  });

  test('every status shows text, not colour alone', async ({ page }) => {
    await useVision(page, 'glasses');
    await page.goto('/create/?format=us-visa');
    await load(page, 'portrait-1200x1600.jpg');
    await page.getByTestId('to-review').click();
    await expect(page.getByTestId('overall-status')).toHaveAttribute('data-overall', 'retake', {
      timeout: 45_000,
    });
    await expect(page.getByTestId('overall-status')).toContainText('Retake required');
    await expect(page.locator('[data-status="blocked"]').first()).toBeVisible();
    const badges = page.locator('[data-status]');
    const n = await badges.count();
    expect(n).toBeGreaterThan(0);
    const allowed = ['Meets this check', 'Needs attention', 'Unable to assess reliably', 'Blocked: fix required'];
    for (let i = 0; i < n; i++) {
      const t = (await badges.nth(i).innerText()).trim();
      expect(allowed.some((a) => t.includes(a)), t).toBe(true);
    }
  });

  test('200 % text size keeps the tool usable without horizontal scroll', async ({ page, isMobile }) => {
    await useVision(page);
    test.skip(isMobile, 'checked on desktop at 640 px wide');
    await page.setViewportSize({ width: 640, height: 800 });
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.fontSize = '200%';
      });
    });
    for (const r of ['/', '/photo-sizes/', '/faq/', '/create/?format=us-visa']) {
      await page.goto(r);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, r).toBeLessThanOrEqual(0);
    }
    await load(page, 'portrait-1200x1600.jpg');
    await page.getByTestId('to-review').click();
    await unlockDownload(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'review at 200 %').toBeLessThanOrEqual(0);
  });
});
