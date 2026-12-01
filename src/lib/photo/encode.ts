/**
 * JPEG quality search. The encoder is injected so the same algorithm runs on a
 * browser canvas and in Node tests. Every attempt encodes the SAME rendered
 * pixels; we never re-encode a previous export.
 */

export type EncodeFn = (quality: number) => Promise<Uint8Array>;

export interface ByteWindow {
  minBytes: number | null;
  maxBytes: number | null;
}

export type SearchResult =
  | { ok: true; bytes: Uint8Array; quality: number; attempts: number }
  | {
      ok: false;
      reason: 'too-detailed' | 'too-flat' | 'window-missed';
      bestSize: number;
      attempts: number;
    };

export const DEFAULT_QUALITY = 0.92;
/** Below this quality the result is not considered adequate detail. */
export const MIN_ACCEPTABLE_QUALITY = 0.5;
const MAX_QUALITY = 1;
const MAX_ATTEMPTS = 14;

function fits(n: number, w: ByteWindow): boolean {
  return (w.maxBytes === null || n <= w.maxBytes) && (w.minBytes === null || n >= w.minBytes);
}

/**
 * Find the highest quality whose output fits the byte window.
 * File size is close to monotonic in quality for a fixed image, so a binary
 * search over quality converges in a few attempts.
 */
export async function searchQuality(encode: EncodeFn, window: ByteWindow): Promise<SearchResult> {
  let attempts = 0;
  const run = async (q: number) => {
    attempts++;
    return encode(q);
  };

  const first = await run(DEFAULT_QUALITY);
  if (fits(first.length, window)) return { ok: true, bytes: first, quality: DEFAULT_QUALITY, attempts };

  if (window.minBytes !== null && first.length < window.minBytes) {
    // Need a bigger file: search upwards.
    const top = await run(MAX_QUALITY);
    if (fits(top.length, window)) {
      // find the lowest-risk point: highest quality that still fits (top fits, done)
      return { ok: true, bytes: top, quality: MAX_QUALITY, attempts };
    }
    if (top.length < window.minBytes) {
      return { ok: false, reason: 'too-flat', bestSize: top.length, attempts };
    }
    // top exceeds max, first below min: window lies strictly between
    return bisect(run, DEFAULT_QUALITY, MAX_QUALITY, window, () => attempts);
  }

  // first is above maxBytes: search downwards
  return bisect(run, MIN_ACCEPTABLE_QUALITY, DEFAULT_QUALITY, window, () => attempts, true);
}

async function bisect(
  run: (q: number) => Promise<Uint8Array>,
  lo: number,
  hi: number,
  window: ByteWindow,
  count: () => number,
  checkLowFirst = false,
): Promise<SearchResult> {
  if (checkLowFirst) {
    const low = await run(lo);
    if (window.maxBytes !== null && low.length > window.maxBytes) {
      return { ok: false, reason: 'too-detailed', bestSize: low.length, attempts: count() };
    }
    if (fits(low.length, window)) {
      // keep as fallback, try to improve quality
      return refine(run, lo, hi, low, window, count);
    }
    // low is below min while hi is above max: narrow window
  }
  return refine(run, lo, hi, null, window, count);
}

async function refine(
  run: (q: number) => Promise<Uint8Array>,
  lo: number,
  hi: number,
  best0: Uint8Array | null,
  window: ByteWindow,
  count: () => number,
): Promise<SearchResult> {
  let best = best0;
  let bestQ = best0 ? lo : 0;
  let closest = best0?.length ?? 0;
  while (count() < MAX_ATTEMPTS && hi - lo > 0.005) {
    const mid = Math.round(((lo + hi) / 2) * 1000) / 1000;
    const b = await run(mid);
    closest = b.length;
    if (fits(b.length, window)) {
      best = b;
      bestQ = mid;
      lo = mid; // try higher quality
    } else if (window.maxBytes !== null && b.length > window.maxBytes) {
      hi = mid;
    } else {
      lo = mid; // below min
    }
  }
  if (best) return { ok: true, bytes: best, quality: bestQ, attempts: count() };
  return { ok: false, reason: 'window-missed', bestSize: closest, attempts: count() };
}
