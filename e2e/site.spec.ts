import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { storageSnapshot, trackExternalRequests } from './helpers';

const ROUTES = [
  '/',
  '/create/',
  '/photo-sizes/',
  '/photo-sizes/us-passport/',
  '/photo-sizes/us-visa/',
  '/photo-tips/',
  '/faq/',
  '/about/',
  '/privacy/',
  '/terms/',
];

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

  test('hero banner artwork is self-hosted, loaded and the whole banner links to F1VisaExperts', async ({
    page,
  }) => {
    await page.goto('/');
    const imgLink = page.getByTestId('hero-ad-image-link');
    await expect(imgLink).toHaveAttribute('target', '_blank');
    await expect(imgLink).toHaveAttribute('rel', /noopener/);
    const href = new URL((await imgLink.getAttribute('href'))!);
    expect(`${href.origin}${href.pathname}`).toBe('https://f1visaexperts.com/');
    expect(href.searchParams.get('utm_content')).toBe('home_hero');
    const img = imgLink.locator('img');
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBeGreaterThan(0);
    const src = await img.evaluate((el: HTMLImageElement) => el.currentSrc);
    expect(new URL(src).origin).toBe(new URL(page.url()).origin);
    expect(await img.getAttribute('alt')).toMatch(/F1VisaExperts/);
    // Banner keeps its aspect ratio and fits the page width (no horizontal scroll).
    const box = (await img.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(1600 / 589, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('hero banner sits beside the headline on wide screens and below it on phones', async ({ page }) => {
    await page.goto('/');
    const h1 = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
    const ad = (await page.getByTestId('hero-ad').boundingBox())!;
    const vw = page.viewportSize()!.width;
    if (vw >= 1024) {
      expect(ad.x).toBeGreaterThan(h1.x + h1.width - 1);
      expect(ad.width).toBeLessThan(vw * 0.5);
    } else {
      expect(ad.y).toBeGreaterThan(h1.y + h1.height);
    }
  });

  test('header share links open each network in a new tab with the PortPose link', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    const row = page.getByTestId('share-links');
    await expect(row.getByRole('link')).toHaveCount(8);
    const enc = encodeURIComponent('https://portpose.com/');
    const want: Record<string, string> = {
      whatsapp: 'https://wa.me/?text=',
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${enc}`,
      instagram: 'https://www.instagram.com/',
      x: `https://twitter.com/intent/tweet?url=${enc}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${enc}`,
      reddit: `https://www.reddit.com/submit?url=${enc}`,
      discord: 'https://discord.com/app',
      snapchat: `https://www.snapchat.com/scan?attachmentUrl=${enc}`,
    };
    for (const [id, prefix] of Object.entries(want)) {
      const a = page.getByTestId(`share-${id}`);
      expect(await a.getAttribute('href')).toContain(prefix);
      await expect(a).toHaveAttribute('target', '_blank');
      await expect(a).toHaveAttribute('rel', /noopener/);
    }
    // Instagram has no web share link: the page link is copied for pasting.
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await context.route(/instagram\.com/, (r) => r.fulfill({ body: 'ok' }));
    await page.getByTestId('share-instagram').click();
    await expect(row.getByRole('status')).toContainText('Link copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://portpose.com/');
  });

  test('header and footer use the sky blue theme and pages keep side margins', async ({ page }) => {
    await page.goto('/');
    const bg = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await bg('header')).toBe('rgb(135, 206, 235)');
    expect(await bg('footer')).toBe('rgb(135, 206, 235)');
    const h1 = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
    expect(h1.x).toBeGreaterThanOrEqual(20);
  });

  test('photo guides and editor instructions are readable without JavaScript', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      await page.goto('/create/?format=us-visa');
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { level: 1 })).toContainText('passport or visa');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        'https://portpose.com/create/',
      );
      for (const [slug, format] of [
        ['us-visa', 'us-visa'],
        ['us-passport', 'us-passport-2in'],
      ]) {
        const path = `/photo-sizes/${slug}/`;
        await main.locator(`a[href="${path}"]`).click();
        await expect(main.locator(`a[href="/create/?format=${format}"]`)).toBeVisible();
        await expect(main.locator('a[href^="https://travel.state.gov/"]').first()).toBeVisible();
        await page.goBack();
      }
    } finally {
      await context.close();
    }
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
