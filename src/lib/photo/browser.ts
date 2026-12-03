'use client';
/**
 * Browser-only photo operations: decode with orientation applied exactly once,
 * render the current transform from the preserved original, encode JPEG.
 * Nothing here persists or transmits pixels.
 */
import { readExifOrientation } from './jpeg';
import { totalRadians, type Size, type Transform } from './geometry';

/** 2x1 JPEG tagged with EXIF orientation 6 (rotate 90 CW). Decodes to 1x2 when the browser applies EXIF. */
const ORIENTATION_PROBE =
  '/9j/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/4AAQSkZJRgABAQAAAQABAAD/2wCEABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2MBERISGBUYLxoaL2NCOEJjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY//AABEIAAEAAgMBEQACEQEDEQH/xAGiAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgsQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+gEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoLEQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2gAMAwEAAhEDEQA/AOQm/wBc/wDvGvssF/u1P/CvyFi/94qer/M//9k=';

let probeResult: Promise<boolean> | null = null;

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function bitmapFrom(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    // Fallback through an <img> element (some browsers decode HEIC only this way).
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return await createImageBitmap(img);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Whether this browser's decode path already applies EXIF orientation. */
export function browserAppliesOrientation(): Promise<boolean> {
  probeResult ??= (async () => {
    try {
      const bmp = await bitmapFrom(new Blob([b64ToBytes(ORIENTATION_PROBE)], { type: 'image/jpeg' }));
      const applied = bmp.width === 1 && bmp.height === 2;
      bmp.close();
      return applied;
    } catch {
      return true;
    }
  })();
  return probeResult;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d', { alpha: true, colorSpace: 'srgb' } as CanvasRenderingContext2DSettings);
  if (!ctx) throw new Error('Canvas unavailable');
  return ctx;
}

/** Apply EXIF orientation manually (only used when the browser did not). */
async function applyOrientation(bmp: ImageBitmap, o: number): Promise<ImageBitmap> {
  if (o === 1) return bmp;
  const swap = o >= 5;
  const w = swap ? bmp.height : bmp.width;
  const h = swap ? bmp.width : bmp.height;
  const c = makeCanvas(w, h);
  const ctx = ctx2d(c);
  const W = bmp.width;
  const H = bmp.height;
  const m: Record<number, [number, number, number, number, number, number]> = {
    2: [-1, 0, 0, 1, W, 0],
    3: [-1, 0, 0, -1, W, H],
    4: [1, 0, 0, -1, 0, H],
    5: [0, 1, 1, 0, 0, 0],
    6: [0, 1, -1, 0, H, 0],
    7: [0, -1, -1, 0, H, W],
    8: [0, -1, 1, 0, 0, W],
  };
  const t = m[o];
  if (t) ctx.setTransform(...t);
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return createImageBitmap(c);
}

export interface DecodedPhoto {
  bitmap: ImageBitmap;
  size: Size;
}

/** Decode a validated file into an upright bitmap. Throws on failure. */
export async function decodePhoto(file: Blob, bytes: Uint8Array): Promise<DecodedPhoto> {
  let bmp = await bitmapFrom(file);
  const o = readExifOrientation(bytes);
  if (o !== 1 && !(await browserAppliesOrientation())) bmp = await applyOrientation(bmp, o);
  return { bitmap: bmp, size: { w: bmp.width, h: bmp.height } };
}

/* ---------- Rendering ---------- */

const pyramids = new WeakMap<ImageBitmap, HTMLCanvasElement[]>();

/** Half-size levels for high quality downscaling (Safari's smoothing aliases at large ratios). */
function level(source: ImageBitmap, k: number): CanvasImageSource {
  if (k === 0) return source;
  let levels = pyramids.get(source);
  if (!levels) {
    levels = [];
    pyramids.set(source, levels);
  }
  for (let i = levels.length; i < k; i++) {
    const prev: CanvasImageSource = i === 0 ? source : levels[i - 1]!;
    const pw = i === 0 ? source.width : levels[i - 1]!.width;
    const ph = i === 0 ? source.height : levels[i - 1]!.height;
    const c = makeCanvas(Math.max(1, Math.round(pw / 2)), Math.max(1, Math.round(ph / 2)));
    const cx = ctx2d(c);
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(prev, 0, 0, c.width, c.height);
    levels.push(c);
  }
  return levels[k - 1]!;
}

export function releasePhoto(bmp: ImageBitmap | null | undefined) {
  if (!bmp) return;
  const levels = pyramids.get(bmp);
  if (levels) {
    for (const c of levels) {
      c.width = 0;
      c.height = 0;
    }
  }
  pyramids.delete(bmp);
  bmp.close();
}

export interface RenderOptions {
  /** Optional foreground mask (same size as the source, alpha = person). Composited onto white. */
  whiteBackgroundMask?: CanvasImageSource | null;
}

/**
 * Draw the source with the transform into a context of size `out`.
 * A tiny overscan (about 1 px) about the image centre avoids anti-aliased edge pixels;
 * clamping already guarantees full coverage. Used for both the live preview and the export,
 * so what you see is what you download.
 */
export function drawInto(
  ctx: CanvasRenderingContext2D,
  source: ImageBitmap,
  t: Transform,
  out: Size,
  opts: RenderOptions = {},
) {
  const overscan = 1 + 2 / Math.min(out.w, out.h);
  const baseScale = t.scale * overscan;
  let k = 0;
  while (baseScale * 2 ** k < 0.5 && k < 6) k++;
  const lvlScale = 2 ** k;
  const img = level(source, k);
  const iw = source.width / lvlScale;
  const ih = source.height / lvlScale;
  const rad = totalRadians(t);

  const place = (c: CanvasRenderingContext2D, src: CanvasImageSource, s: number, w: number, h: number) => {
    c.save();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.translate(out.w / 2 + t.tx, out.h / 2 + t.ty);
    c.rotate(rad);
    c.scale(s, s);
    c.drawImage(src, -w / 2, -h / 2, w, h);
    c.restore();
  };

  ctx.clearRect(0, 0, out.w, out.h);
  if (opts.whiteBackgroundMask) {
    // Foreground = original pixels kept where the mask is opaque, composited onto solid white.
    const fg = makeCanvas(out.w, out.h);
    const fctx = ctx2d(fg);
    place(fctx, img, baseScale * lvlScale, iw, ih);
    fctx.globalCompositeOperation = 'destination-in';
    place(fctx, opts.whiteBackgroundMask, baseScale, source.width, source.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.w, out.h);
    ctx.drawImage(fg, 0, 0);
    fg.width = 0;
    fg.height = 0;
  } else {
    place(ctx, img, baseScale * lvlScale, iw, ih);
  }
}

/** Render the final output into a new canvas. */
export function renderOutput(source: ImageBitmap, t: Transform, out: Size, opts: RenderOptions = {}) {
  const canvas = makeCanvas(out.w, out.h);
  drawInto(ctx2d(canvas), source, t, out, opts);
  return canvas;
}

/** Scale a transform defined for `out` to a smaller preview canvas. */
export function scaleTransform(t: Transform, k: number): Transform {
  return { ...t, scale: t.scale * k, tx: t.tx * k, ty: t.ty * k };
}

/**
 * True when every pixel is fully opaque (source transparency check). Run it on a render
 * of the original pixels without any background mask: compositing onto white would hide
 * source transparency. Any alpha below 255 fails, since JPEG encoding would flatten it.
 */
export function allOpaque(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return false;
  return true;
}

/** Free a temporary canvas's backing store right away instead of waiting for GC. */
export function releaseCanvas(c: HTMLCanvasElement | null | undefined) {
  if (!c) return;
  c.width = 0;
  c.height = 0;
}

/** Reads the canvas pixels once (used for the transparency check and the estimates). */
export function readPixels(canvas: HTMLCanvasElement): Uint8ClampedArray {
  return ctx2d(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
}

export function encodeCanvas(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Encoding failed'));
        blob.arrayBuffer().then((b) => resolve(new Uint8Array(b)), reject);
      },
      'image/jpeg',
      quality,
    );
  });
}

/** Independent decode of the final bytes. */
export async function decodesInBrowser(bytes: Uint8Array): Promise<boolean> {
  try {
    const bmp = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }));
    const ok = bmp.width > 0 && bmp.height > 0;
    bmp.close();
    return ok;
  } catch {
    return false;
  }
}
