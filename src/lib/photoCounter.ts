/**
 * Homepage "Free Photos Processed" counter. The owner set the starting figure (Dec 3 2026);
 * the server counter (deploy/server/portpose-counter) adds one for each photo downloaded.
 *
 * Privacy: the request is an empty same-origin POST with one fixed header. It never carries the
 * photo, previews, measurements, file names, format or anything typed. Nothing is stored in the
 * browser. If the counter cannot be reached the page shows the starting figure and the tool works
 * exactly as before.
 */
export const PHOTOS_PROCESSED_BASE = 4397;
export const PHOTOS_PROCESSED_PATH = '/api/photos-processed';
const TIMEOUT_MS = 4000;

/** Total shown on the page: starting figure plus the server count (invalid values count as 0). */
export function photosProcessedTotal(serverCount: unknown): number {
  const n =
    typeof serverCount === 'number' && Number.isSafeInteger(serverCount) && serverCount > 0 ? serverCount : 0;
  return PHOTOS_PROCESSED_BASE + n;
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}

async function request(init: RequestInit, signal?: AbortSignal): Promise<number | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(PHOTOS_PROCESSED_PATH, {
      ...init,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: ctrl.signal,
    });
    // 429 still carries the current count.
    if (!res.ok && res.status !== 429) return null;
    const data: unknown = await res.json();
    const count = (data as { count?: unknown } | null)?.count;
    return typeof count === 'number' ? photosProcessedTotal(count) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Current total, or null when the counter is unavailable. */
export function fetchPhotosProcessed(signal?: AbortSignal) {
  return request({ method: 'GET' }, signal);
}

/** Adds one processed photo. Fire and forget: failures are ignored and never block the download. */
export function recordPhotoProcessed() {
  void request({ method: 'POST', headers: { 'X-PortPose-Event': 'download' }, keepalive: true });
}
