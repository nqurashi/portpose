import { expect, type Page } from '@playwright/test';

/** Query parameters the static site itself uses: the Next.js RSC prefetch key and the format link. */
const FORMATS = new Set(['us-visa', 'us-passport-2in', 'custom']);
const allowedQuery = (k: string, v: string) => k === '_rsc' || (k === 'format' && FORMATS.has(v));

/** The only non-GET request the site makes: an empty POST that adds one to the homepage counter. */
export const COUNTER_PATH = '/api/photos-processed';

/**
 * Records every request that could carry photo data off the device: any other origin, and
 * any same-origin request that is not a plain static GET/HEAD (a method other than GET/HEAD,
 * a request body, or an unexpected query parameter). The one exception is the counter POST, which
 * must still have no body and no query. `markers` (for example a test photo's
 * file name) must never appear in any request URL or body. An empty array means none.
 */
export function trackExternalRequests(page: Page, baseURL: string, markers: string[] = []) {
  const flagged: string[] = [];
  const origin = new URL(baseURL).origin;
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return;
    const url = new URL(u);
    const body = r.postData() ?? '';
    if (url.origin !== origin) flagged.push(u);
    else if (r.method() === 'POST' && url.pathname === COUNTER_PATH && !url.search && !body) return;
    else if (r.method() !== 'GET' && r.method() !== 'HEAD') flagged.push(`${r.method()} ${u}`);
    else if (body) flagged.push(`body ${u}`);
    else if ([...url.searchParams].some(([k, v]) => !allowedQuery(k, v))) flagged.push(`query ${u}`);
    for (const m of markers) if (u.includes(m) || body.includes(m)) flagged.push(`marker ${m} in ${u}`);
  });
  return flagged;
}

/** Snapshot of application-controlled storage. */
export async function storageSnapshot(page: Page) {
  return page.evaluate(async () => {
    const idb = 'databases' in indexedDB ? (await indexedDB.databases()).map((d) => d.name) : [];
    const caches = 'caches' in window ? await window.caches.keys() : [];
    return { local: localStorage.length, session: sessionStorage.length, idb, caches };
  });
}

/**
 * Deterministic photo-check results for synthetic fixtures (no real people are committed, so
 * the real models correctly find no face in them). Must run before the page loads.
 */
export type VisionKind =
  | 'compliant'
  | 'glasses'
  | 'possible-glasses'
  | 'background'
  | 'no-face'
  | 'eyes-closed'
  | 'eyes-partly'
  | 'error';
export const useVision = (page: Page, kind: VisionKind = 'compliant') =>
  page.addInitScript((k) => {
    (window as unknown as { __PORTPOSE_E2E_VISION__: string }).__PORTPOSE_E2E_VISION__ = k;
  }, kind);

/** On the review step: wait for the checks, give every review and declaration, wait for Download. */
export async function unlockDownload(page: Page) {
  const status = page.getByTestId('overall-status');
  await expect(status).toBeVisible({ timeout: 45_000 });
  await expect(status).not.toHaveAttribute('data-overall', 'checking', { timeout: 45_000 });
  for (const box of await page.locator('[data-testid^="declare-"], [data-testid^="review-"]').all()) {
    await box.check();
  }
  await expect(page.getByTestId('download')).toBeVisible({ timeout: 30_000 });
}
