/** Simple, explainable image statistics on RGBA pixels (estimates only). */
export interface ImageStats {
  meanLuma: number;
  /** Fraction of pixels at or above 250 luma. */
  clippedHigh: number;
  /** Fraction of pixels at or below 5 luma. */
  clippedLow: number;
  /** Variance of the Laplacian of luma: higher means more fine detail / sharper. */
  sharpness: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function imageStats(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  region?: Rect,
): ImageStats {
  const r = region
    ? {
        x: Math.max(0, Math.floor(region.x)),
        y: Math.max(0, Math.floor(region.y)),
        w: Math.min(width, Math.ceil(region.x + region.w)) - Math.max(0, Math.floor(region.x)),
        h: Math.min(height, Math.ceil(region.y + region.h)) - Math.max(0, Math.floor(region.y)),
      }
    : { x: 0, y: 0, w: width, h: height };
  if (r.w < 3 || r.h < 3) return { meanLuma: 0, clippedHigh: 0, clippedLow: 0, sharpness: 0 };
  const luma = new Float32Array(r.w * r.h);
  let sum = 0;
  let hi = 0;
  let lo = 0;
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const i = ((r.y + y) * width + (r.x + x)) * 4;
      const l = 0.2126 * (rgba[i] ?? 0) + 0.7152 * (rgba[i + 1] ?? 0) + 0.0722 * (rgba[i + 2] ?? 0);
      luma[y * r.w + x] = l;
      sum += l;
      if (l >= 250) hi++;
      if (l <= 5) lo++;
    }
  }
  const n = r.w * r.h;
  let lsum = 0;
  let lsq = 0;
  let m = 0;
  for (let y = 1; y < r.h - 1; y++) {
    for (let x = 1; x < r.w - 1; x++) {
      const c = y * r.w + x;
      const lap = 4 * luma[c]! - luma[c - 1]! - luma[c + 1]! - luma[c - r.w]! - luma[c + r.w]!;
      lsum += lap;
      lsq += lap * lap;
      m++;
    }
  }
  const mean = lsum / m;
  return { meanLuma: sum / n, clippedHigh: hi / n, clippedLow: lo / n, sharpness: lsq / m - mean * mean };
}

export const STAT_THRESHOLDS = {
  sharpnessLow: 18,
  darkMean: 70,
  brightMean: 215,
  clippedHigh: 0.08,
  clippedLow: 0.08,
} as const;
