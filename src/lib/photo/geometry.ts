/**
 * Crop transform model.
 *
 * The output canvas is W x H. The (already orientation-corrected) source image,
 * iw x ih, is drawn with its centre at (W/2 + tx, H/2 + ty), rotated by
 * `quarterTurns * 90 + fineDeg` degrees and scaled uniformly by `scale`
 * (output px per source px). Uniform scale guarantees the person is never
 * stretched. Clamping keeps the output fully covered by source pixels so no
 * content is ever invented.
 */

export interface Size {
  w: number;
  h: number;
}

export interface Transform {
  scale: number;
  tx: number;
  ty: number;
  quarterTurns: 0 | 1 | 2 | 3;
  /** Small straightening rotation, degrees. */
  fineDeg: number;
}

export const MAX_FINE_DEG = 10;
/** Maximum zoom relative to the minimum cover scale. */
export const MAX_ZOOM = 8;

export function totalRadians(t: Pick<Transform, 'quarterTurns' | 'fineDeg'>): number {
  return ((t.quarterTurns * 90 + t.fineDeg) * Math.PI) / 180;
}

/** Smallest scale at which the rotated source can cover the output. */
export function minCoverScale(src: Size, out: Size, rad: number): number {
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return Math.max((out.w * c + out.h * s) / src.w, (out.w * s + out.h * c) / src.h);
}

function rotate(x: number, y: number, rad: number): [number, number] {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [x * c - y * s, x * s + y * c];
}

/** Clamp scale and offsets so the output stays fully covered. */
export function clampTransform(t: Transform, src: Size, out: Size): Transform {
  const fineDeg = Math.max(-MAX_FINE_DEG, Math.min(MAX_FINE_DEG, t.fineDeg));
  const rad = totalRadians({ quarterTurns: t.quarterTurns, fineDeg });
  const minS = minCoverScale(src, out, rad);
  const scale = Math.min(Math.max(t.scale, minS), minS * MAX_ZOOM);
  // Work in the image's rotated frame: u = R(-rad) * t
  const [ux0, uy0] = rotate(t.tx, t.ty, -rad);
  const corners: [number, number][] = [
    [-out.w / 2, -out.h / 2],
    [out.w / 2, -out.h / 2],
    [out.w / 2, out.h / 2],
    [-out.w / 2, out.h / 2],
  ].map(([x, y]) => rotate(x as number, y as number, -rad));
  const halfW = (src.w * scale) / 2;
  const halfH = (src.h * scale) / 2;
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const lowX = Math.max(...xs) - halfW;
  const highX = Math.min(...xs) + halfW;
  const lowY = Math.max(...ys) - halfH;
  const highY = Math.min(...ys) + halfH;
  const eps = 1e-9;
  const ux = lowX > highX + eps ? 0 : Math.min(Math.max(ux0, lowX), highX);
  const uy = lowY > highY + eps ? 0 : Math.min(Math.max(uy0, lowY), highY);
  const [tx, ty] = rotate(ux, uy, rad);
  return { scale, tx, ty, quarterTurns: t.quarterTurns, fineDeg };
}

export function initialTransform(
  src: Size,
  out: Size,
  quarterTurns: Transform['quarterTurns'] = 0,
): Transform {
  const rad = totalRadians({ quarterTurns, fineDeg: 0 });
  return { scale: minCoverScale(src, out, rad), tx: 0, ty: 0, quarterTurns, fineDeg: 0 };
}

/** Map a point in source pixel coordinates to output pixel coordinates. */
export function sourceToOutput(p: { x: number; y: number }, t: Transform, src: Size, out: Size) {
  const rad = totalRadians(t);
  const [rx, ry] = rotate((p.x - src.w / 2) * t.scale, (p.y - src.h / 2) * t.scale, rad);
  return { x: out.w / 2 + t.tx + rx, y: out.h / 2 + t.ty + ry };
}

/** Map a point in output pixel coordinates back to source pixel coordinates. */
export function outputToSource(p: { x: number; y: number }, t: Transform, src: Size, out: Size) {
  const rad = totalRadians(t);
  const [rx, ry] = rotate(p.x - out.w / 2 - t.tx, p.y - out.h / 2 - t.ty, -rad);
  return { x: rx / t.scale + src.w / 2, y: ry / t.scale + src.h / 2 };
}

/** True when every output corner maps inside the source image (within tolerance). */
export function isCovered(t: Transform, src: Size, out: Size, tolPx = 0.5): boolean {
  const pts = [
    { x: 0, y: 0 },
    { x: out.w, y: 0 },
    { x: out.w, y: out.h },
    { x: 0, y: out.h },
  ];
  return pts.every((p) => {
    const s = outputToSource(p, t, src, out);
    return s.x >= -tolPx && s.x <= src.w + tolPx && s.y >= -tolPx && s.y <= src.h + tolPx;
  });
}

/** Source size after applying quarter turns (what the user sees as width/height). */
export function rotatedSize(src: Size, quarterTurns: number): Size {
  return quarterTurns % 2 === 1 ? { w: src.h, h: src.w } : src;
}

/**
 * Suggest a transform from estimated face geometry in source pixels.
 * `crownY`/`chinY` bound the head (crown incl. hair is estimated); `eyeY` is the eye line,
 * `centerX` the face centre and `rollDeg` the estimated tilt. Targets the middle of the
 * profile's head-height and eye-line ranges.
 */
export function suggestTransform(
  face: { centerX: number; eyeY: number; crownY: number; chinY: number; rollDeg: number },
  framing: {
    headMinPct: number;
    headMaxPct: number;
    eyeFromBottomMinPct: number;
    eyeFromBottomMaxPct: number;
  },
  src: Size,
  out: Size,
  quarterTurns: Transform['quarterTurns'] = 0,
): { transform: Transform; feasible: boolean } {
  const headSrc = Math.max(1, face.chinY - face.crownY);
  const targetHeadPct = (framing.headMinPct + framing.headMaxPct) / 2;
  const targetEyeFromTop = out.h * (1 - (framing.eyeFromBottomMinPct + framing.eyeFromBottomMaxPct) / 200);
  const wanted = (out.h * targetHeadPct) / 100 / headSrc;
  const fineDeg = Math.max(-MAX_FINE_DEG, Math.min(MAX_FINE_DEG, -face.rollDeg));
  const base: Transform = { scale: wanted, tx: 0, ty: 0, quarterTurns, fineDeg };
  // place the eye-line centre at (out.w/2, targetEyeFromTop)
  const p = sourceToOutput({ x: face.centerX, y: face.eyeY }, base, src, out);
  const raw: Transform = { ...base, tx: out.w / 2 - p.x, ty: targetEyeFromTop - p.y };
  const clamped = clampTransform(raw, src, out);
  const feasible =
    Math.abs(clamped.scale - raw.scale) / raw.scale < 0.02 &&
    Math.abs(clamped.tx - raw.tx) < out.w * 0.02 &&
    Math.abs(clamped.ty - raw.ty) < out.h * 0.02;
  return { transform: clamped, feasible };
}

/**
 * Pan with zoom assist. When the photo already fills the frame along an axis (for example a
 * portrait phone photo in a square frame at 100 %), a sideways move would be clamped to zero.
 * Instead, grow the scale (never shrink it) just enough that the requested offset stays fully
 * covered, so the photo follows the finger and no empty area is ever shown or exported.
 */
export function panWithZoomAssist(t: Transform, src: Size, out: Size): Transform {
  const fits = (s: number) => {
    const c = clampTransform({ ...t, scale: s }, src, out);
    return Math.abs(c.tx - t.tx) < 0.01 && Math.abs(c.ty - t.ty) < 0.01;
  };
  const rad = totalRadians(t);
  const minS = minCoverScale(src, out, rad);
  const lo0 = Math.max(t.scale, minS);
  if (fits(lo0)) return clampTransform(t, src, out);
  const hi0 = minS * MAX_ZOOM;
  if (!fits(hi0)) return clampTransform({ ...t, scale: hi0 }, src, out);
  let lo = lo0;
  let hi = hi0;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return clampTransform({ ...t, scale: hi }, src, out);
}
