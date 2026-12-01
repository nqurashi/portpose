import jpeg from 'jpeg-js';

/** Deterministic pseudo-random generator so tests are reproducible. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export type Pattern = 'noise' | 'gradient' | 'flat' | 'portrait';

export function makeRgba(w: number, h: number, pattern: Pattern, seed = 1): Uint8Array {
  const r = rng(seed);
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let v: [number, number, number];
      if (pattern === 'flat') v = [240, 240, 240];
      else if (pattern === 'gradient') v = [(x * 255) / w, (y * 255) / h, 128];
      else if (pattern === 'noise') v = [r() * 255, r() * 255, r() * 255];
      else {
        // light background, skin-tone ellipse with mild texture
        const dx = (x - w / 2) / (w * 0.22);
        const dy = (y - h * 0.45) / (h * 0.3);
        const inside = dx * dx + dy * dy < 1;
        const n = (r() - 0.5) * 30;
        v = inside ? [200 + n, 160 + n, 130 + n] : [235 + n / 3, 235 + n / 3, 230 + n / 3];
      }
      data[i] = v[0];
      data[i + 1] = v[1];
      data[i + 2] = v[2];
      data[i + 3] = 255;
    }
  }
  return data;
}

export function encodeJpeg(w: number, h: number, pattern: Pattern, quality = 90, seed = 1): Uint8Array {
  const raw = jpeg.encode({ data: makeRgba(w, h, pattern, seed), width: w, height: h }, quality);
  return new Uint8Array(raw.data);
}

/** Encoder factory: same pixels, varying quality (mirrors canvas.toBlob). */
export function encoderFor(w: number, h: number, pattern: Pattern, seed = 1) {
  const rgba = makeRgba(w, h, pattern, seed);
  return async (q: number) =>
    new Uint8Array(jpeg.encode({ data: rgba, width: w, height: h }, Math.round(q * 100)).data);
}

export async function decodes(bytes: Uint8Array): Promise<boolean> {
  try {
    const d = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 512 });
    return d.width > 0 && d.height > 0;
  } catch {
    return false;
  }
}
