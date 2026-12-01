import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { storageSnapshot, trackExternalRequests } from './helpers';

const ROUTES = ['/', '/create/', '/photo-sizes/', '/photo-tips/', '/faq/', '/about/', '/privacy/', '/terms/'];

test.describe('site', () => {
  test('home hero shows the labelled F1VisaExperts banner with fixed UTM link', async ({ page }) => {
    await page.goto('/');
    const ad = page.getByTestId('hero-ad');
    await expect(ad).toBeVisible();
    await expect(ad).toContainText('Advertisement: F1VisaExperts.com');
    const link = ad.getByRole('link', { name: /Visit F1VisaExperts/ });
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    const href = new URL((await link.getAttribute('href'))!);
    expect(href.origin).toBe('https://f1visaexperts.com');
    expect(Object.fromEntries(href.searchParams)).toEqual({
      utm_source: 'portpose',
      utm_medium: 'referral',
      utm_campaign: 'free_photo_tool',
      utm_content: 'home_hero',
    });
    // Create Photo stays visible and unobstructed
    const cta = page.getByTestId('hero-cta');
    await expect(cta).toBeVisible();
    await expect(cta).toBeInViewport();
  });

  test('main navigation and footer links work', async ({ page, isMobile }) => {
    await page.goto('/');
    if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Photo Sizes' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Photo sizes' })).toBeVisible();
    for (const name of ['About', 'Privacy', 'Terms']) {
      await page.getByRole('contentinfo').getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
  });

  test('no external requests and no app storage on any page', async ({ page, baseURL }) => {
    const external = trackExternalRequests(page, baseURL!);
    for (const r of ROUTES) {
      await page.goto(r, { waitUntil: 'networkidle' });
    }
    expect(external).toEqual([]);
    expect(await storageSnapshot(page)).toEqual({ local: 0, session: 0, idb: [], caches: [] });
  });

  test('pages have one h1, a title, a canonical URL and no axe violations', async ({ page }) => {
    for (const r of ROUTES) {
      await page.goto(r);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page).toHaveTitle(/PortPose/);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        new RegExp(`^https://portpose.com${r}$`),
      );
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(
        results.violations.map((v) => `${r}: ${v.id} ${v.nodes.map((n) => n.target).join(',')}`),
      ).toEqual([]);
    }
  });

  test('no console errors, CSP violations or page errors on any page', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 200)}`);
    });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 200)}`));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    for (const r of [...ROUTES, '/create/?format=us-visa']) {
      await page.goto(r, { waitUntil: 'networkidle' });
    }
    expect(problems).toEqual([]);
  });

  test('no horizontal scroll at 320 px', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const page = await ctx.newPage();
    for (const r of ROUTES) {
      await page.goto(r);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, r).toBeLessThanOrEqual(0);
    }
    await ctx.close();
  });

  test('unknown routes return the 404 page', async ({ page }) => {
    const res = await page.goto('/does-not-exist/');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
