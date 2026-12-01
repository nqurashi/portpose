import type { Page } from '@playwright/test';

/** Records every request whose origin differs from the site (photo data must never leave). */
export function trackExternalRequests(page: Page, baseURL: string) {
  const external: string[] = [];
  const origin = new URL(baseURL).origin;
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return;
    if (new URL(u).origin !== origin) external.push(u);
  });
  return external;
}

/** Snapshot of application-controlled storage. */
export async function storageSnapshot(page: Page) {
  return page.evaluate(async () => {
    const idb = 'databases' in indexedDB ? (await indexedDB.databases()).map((d) => d.name) : [];
    const caches = 'caches' in window ? await window.caches.keys() : [];
    return { local: localStorage.length, session: sessionStorage.length, idb, caches };
  });
}
