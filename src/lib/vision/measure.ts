/**
 * Pure, explainable measurements on the final candidate photo. No model code here: the
 * browser layer runs MediaPipe and passes plain arrays in, so every rule is unit tested.
 *
 * Thresholds were calibrated on the owner's two reference photos (glasses, cabinets behind)
 * and 72 synthetic, generated faces (no real people, varied age, skin tone and eyewear), see
 * docs/VALIDATION.md. They are estimates: each measurement returns pass, fail or uncertain,
 * and uncertain is never shown or counted as a pass.
 */

/** Bumped whenever a threshold or measurement changes, so earlier results are discarded. */
export const ANALYSIS_VERSION = '2026-12-04.2';

export type Verdict = 'pass' | 'fail' | 'uncertain';

export interface Pt {
  x: number;
  y: number;
}

export interface Pixels {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

/** Person confidence 0..255, any resolution (scaled to the pixel grid). */
export interface PersonMask {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}

export const THRESHOLDS = {
  /**
   * The model reads a level, camera-facing head as about +3 degrees pitch (median of the
   * calibration set), so pitch is measured from that offset. Camera below the face reads negative.
   */
  pose: { pitchOffsetDeg: 3, passDeg: 10, pitchFailDeg: 16, yawFailDeg: 15 },
  eyes: { openBelow: 0.35, closedAbove: 0.6, gazeAbove: 0.6, infantClosedAbove: 0.85 },
  mouth: { closedBelow: 0.2, openAbove: 0.35 },
  roll: { passDeg: 5 },
  glasses: { detected: 55, supported: 38, supportRatio: 1.2, possible: 30 },
  background: {
    minFraction: 0.04,
    whiteLuma: 165,
    whiteChroma: 45,
    failWhite: 0.7,
    passWhite: 0.88,
    failMeanLuma: 150,
    edge: 24,
    failEdges: 0.06,
    passEdges: 0.03,
    grid: 6,
    cellMinBg: 0.35,
    cellFailWhite: 0.5,
    cellPassWhite: 0.8,
  },
  lighting: { failRatio: 0.55, passRatio: 0.7 },
} as const;

const luma = (d: ArrayLike<number>, i: number) =>
  0.2126 * (d[i] ?? 0) + 0.7152 * (d[i + 1] ?? 0) + 0.0722 * (d[i + 2] ?? 0);

/* ------------------------------------------------------------------ pose */

export interface HeadPose {
  pitchDeg: number;
  yawDeg: number;
  rollDeg: number;
}

/** Euler angles from MediaPipe's 4x4 column-major facial transformation matrix. */
export function headPose(m: ArrayLike<number>): HeadPose | null {
  if (m.length < 16) return null;
  const r = (i: number, j: number) => m[j * 4 + i] ?? 0;
  const deg = 180 / Math.PI;
  return {
    pitchDeg: Math.asin(Math.max(-1, Math.min(1, -r(1, 2)))) * deg,
    yawDeg: Math.atan2(r(0, 2), r(2, 2)) * deg,
    rollDeg: Math.atan2(r(1, 0), r(1, 1)) * deg,
  };
}

/** Deviation from facing the camera, in degrees (pitch corrected for the model bias). */
export function poseDeviation(p: HeadPose): { pitch: number; yaw: number } {
  return { pitch: Math.abs(p.pitchDeg - THRESHOLDS.pose.pitchOffsetDeg), yaw: Math.abs(p.yawDeg) };
}

export function poseVerdict(p: HeadPose): Verdict {
  const t = THRESHOLDS.pose;
  const d = poseDeviation(p);
  if (d.pitch > t.pitchFailDeg || d.yaw > t.yawFailDeg) return 'fail';
  if (Math.max(d.pitch, d.yaw) > t.passDeg) return 'uncertain';
  return 'pass';
}

/* -------------------------------------------------------- eyes and mouth */

export type Blendshapes = Record<string, number>;

const bs = (b: Blendshapes, k: string) => b[k] ?? 0;

export interface EyeMeasure {
  blink: number;
  gaze: number;
}

export function eyeMeasure(b: Blendshapes): EyeMeasure {
  const blink = Math.max(bs(b, 'eyeBlinkLeft'), bs(b, 'eyeBlinkRight'));
  const gaze = Math.max(
    ...['eyeLookDown', 'eyeLookUp', 'eyeLookIn', 'eyeLookOut'].map(
      (k) => (bs(b, `${k}Left`) + bs(b, `${k}Right`)) / 2,
    ),
  );
  return { blink, gaze };
}

export function eyesVerdict(e: EyeMeasure): Verdict {
  if (e.blink > THRESHOLDS.eyes.closedAbove) return 'fail';
  if (e.blink > THRESHOLDS.eyes.openBelow || e.gaze > THRESHOLDS.eyes.gazeAbove) return 'uncertain';
  return 'pass';
}

export function mouthVerdict(b: Blendshapes): { jawOpen: number; verdict: Verdict } {
  const jawOpen = bs(b, 'jawOpen');
  return {
    jawOpen,
    verdict:
      jawOpen > THRESHOLDS.mouth.openAbove
        ? 'fail'
        : jawOpen > THRESHOLDS.mouth.closedBelow
          ? 'uncertain'
          : 'pass',
  };
}

/* --------------------------------------------------------------- glasses */

/** Face-aligned sampling frame: unit = distance between the iris centres. */
interface FaceFrame {
  cx: number;
  cy: number;
  ux: number;
  uy: number;
  iod: number;
}

function faceFrame(eyeA: Pt, eyeB: Pt): FaceFrame | null {
  const [l, r] = eyeA.x <= eyeB.x ? [eyeA, eyeB] : [eyeB, eyeA];
  const iod = Math.hypot(r.x - l.x, r.y - l.y);
  if (!Number.isFinite(iod) || iod < 8) return null;
  return { cx: (l.x + r.x) / 2, cy: (l.y + r.y) / 2, ux: (r.x - l.x) / iod, uy: (r.y - l.y) / iod, iod };
}

/** Patch resolution: samples per interocular distance. */
const K = 64;
const A0 = -1.2;
const B0 = -0.6;
const PW = Math.round(2.4 * K);
const PH = Math.round(1.4 * K);

/**
 * Luma patch aligned to the eyes (a: along the eye line, b: down the face), box-filtered
 * so a thin frame survives downscaling from large photos.
 */
export function alignedPatch(px: Pixels, eyeA: Pt, eyeB: Pt): Float32Array | null {
  const f = faceFrame(eyeA, eyeB);
  if (!f) return null;
  const { width: W, height: H, data } = px;
  const step = f.iod / K; // source px per patch px
  const n = Math.max(1, Math.min(4, Math.ceil(step)));
  const at = (x: number, y: number) => {
    const xi = Math.max(0, Math.min(W - 1, Math.round(x)));
    const yi = Math.max(0, Math.min(H - 1, Math.round(y)));
    return luma(data, (yi * W + xi) * 4);
  };
  const out = new Float32Array(PW * PH);
  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < PW; x++) {
      const a = A0 + x / K;
      const b = B0 + y / K;
      let s = 0;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const da = a + ((i + 0.5) / n - 0.5) / K;
          const db = b + ((j + 0.5) / n - 0.5) / K;
          s += at(f.cx + (da * f.ux - db * f.uy) * f.iod, f.cy + (da * f.uy + db * f.ux) * f.iod);
        }
      }
      out[y * PW + x] = s / (n * n);
    }
  }
  return out;
}

export interface GlassesMeasure {
  /** Strength of a thin, continuous line across the nose bridge (glasses bridge), % of skin luma. */
  bridge: number;
  /** Same measure lower on the nose, where frames never sit: the skin texture reference. */
  texture: number;
  level: 'detected' | 'possible' | 'none';
}

export function glassesMeasure(patch: Float32Array): GlassesMeasure {
  const at = (x: number, y: number) => patch[Math.max(0, Math.min(PH - 1, y)) * PW + x] ?? 0;
  const col = (a: number) => Math.round((a - A0) * K);
  const row = (b: number) => Math.round((b - B0) * K);
  const ridge = (x: number, y: number, k: number) => 2 * at(x, y) - at(x, y - k) - at(x, y + k);
  // Best horizontal thin line (bright or dark) crossing the zone, allowing a slight slant.
  const zone = (a0: number, a1: number, b0: number, b1: number) => {
    let best = 0;
    for (let y = row(b0); y <= row(b1); y++) {
      for (const sign of [1, -1]) {
        let sum = 0;
        let n = 0;
        for (let x = col(a0); x <= col(a1); x++) {
          let m = -Infinity;
          for (let dy = -2; dy <= 2; dy++) {
            m = Math.max(m, sign * ridge(x, y + dy, 2), sign * ridge(x, y + dy, 3));
          }
          sum += m;
          n++;
        }
        best = Math.max(best, sum / n);
      }
    }
    return best;
  };
  let skin = 0;
  let cnt = 0;
  for (let y = row(0.2); y < row(0.6); y++) {
    for (let x = col(-0.15); x < col(0.15); x++) {
      skin += at(x, y);
      cnt++;
    }
  }
  const ref = Math.max(20, skin / Math.max(1, cnt));
  const bridge = (zone(-0.2, 0.2, -0.3, 0.15) / ref) * 100;
  const texture = (zone(-0.2, 0.2, 0.35, 0.6) / ref) * 100;
  const g = THRESHOLDS.glasses;
  const level =
    bridge >= g.detected || (bridge >= g.supported && bridge >= texture * g.supportRatio)
      ? 'detected'
      : bridge >= g.possible
        ? 'possible'
        : 'none';
  return { bridge, texture, level };
}

/* ------------------------------------------------------------ background */

export interface BackgroundMeasure {
  /** Share of the photo that is background (not person). */
  fraction: number;
  meanLuma: number;
  /** Share of background pixels that are white or off-white. */
  whiteShare: number;
  /** Share of background pixels on a visible edge (objects, patterns, shadows). */
  edgeShare: number;
  /** Lowest white share in any grid cell that is mostly background (1 = none measured). */
  worstCell: number;
  verdict: Verdict;
  reason: 'none' | 'too-little' | 'not-white' | 'objects';
}

/** Background = pixels the segmenter is confident are not the person (all of them, not just corners). */
export function backgroundMeasure(px: Pixels, mask: PersonMask): BackgroundMeasure {
  const { width: W, height: H, data } = px;
  const t = THRESHOLDS.background;
  const isBg = (x: number, y: number) => {
    const mx = Math.min(mask.width - 1, Math.floor((x / W) * mask.width));
    const my = Math.min(mask.height - 1, Math.floor((y / H) * mask.height));
    return (mask.data[my * mask.width + mx] ?? 255) < 26;
  };
  let n = 0;
  let sum = 0;
  let white = 0;
  let edges = 0;
  // Local test on a grid, so an object in one part of the background is not averaged away.
  const G = t.grid;
  const cellN = new Uint32Array(G * G);
  const cellWhite = new Uint32Array(G * G);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!isBg(x, y)) continue;
      const i = (y * W + x) * 4;
      const l = luma(data, i);
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      n++;
      sum += l;
      const c = Math.min(G - 1, Math.floor((y / H) * G)) * G + Math.min(G - 1, Math.floor((x / W) * G));
      cellN[c]!++;
      if (l >= t.whiteLuma && Math.max(r, g, b) - Math.min(r, g, b) <= t.whiteChroma) {
        white++;
        cellWhite[c]!++;
      }
      // Edges only between background pixels, so the person's outline does not count.
      if (isBg(x + 1, y) && isBg(x - 1, y) && isBg(x, y + 1) && isBg(x, y - 1)) {
        const gx = luma(data, i + 4) - luma(data, i - 4);
        const gy = luma(data, i + W * 4) - luma(data, i - W * 4);
        if (Math.hypot(gx, gy) > t.edge) edges++;
      }
    }
  }
  const fraction = n / (W * H);
  const meanLuma = n ? sum / n : 0;
  const whiteShare = n ? white / n : 0;
  const edgeShare = n ? edges / n : 0;
  const cellArea = (W * H) / (G * G);
  let worstCell = 1;
  for (let c = 0; c < G * G; c++) {
    if (cellN[c]! >= cellArea * t.cellMinBg) worstCell = Math.min(worstCell, cellWhite[c]! / cellN[c]!);
  }
  let verdict: Verdict = 'pass';
  let reason: BackgroundMeasure['reason'] = 'none';
  if (fraction < t.minFraction) {
    verdict = 'uncertain';
    reason = 'too-little';
  } else if (whiteShare < t.failWhite || meanLuma < t.failMeanLuma) {
    verdict = 'fail';
    reason = 'not-white';
  } else if (edgeShare > t.failEdges || worstCell < t.cellFailWhite) {
    verdict = 'fail';
    reason = 'objects';
  } else if (whiteShare < t.passWhite || edgeShare > t.passEdges || worstCell < t.cellPassWhite) {
    verdict = 'uncertain';
    reason = whiteShare < t.passWhite ? 'not-white' : 'objects';
  }
  return { fraction, meanLuma, whiteShare, edgeShare, worstCell, verdict, reason };
}

/* -------------------------------------------------------------- lighting */

export interface LightingMeasure {
  /** Darker cheek luma / brighter cheek luma (1 = even). */
  sideRatio: number;
  verdict: Verdict;
}

/** Compares the two cheeks (below each eye) to find strong side shadows. */
export function lightingMeasure(px: Pixels, eyeA: Pt, eyeB: Pt): LightingMeasure | null {
  const f = faceFrame(eyeA, eyeB);
  if (!f) return null;
  const { width: W, height: H, data } = px;
  const mean = (a: number) => {
    let s = 0;
    let n = 0;
    for (let db = 0.45; db <= 0.75; db += 0.05) {
      for (let da = a - 0.15; da <= a + 0.15; da += 0.05) {
        const x = Math.round(f.cx + (da * f.ux - db * f.uy) * f.iod);
        const y = Math.round(f.cy + (da * f.uy + db * f.ux) * f.iod);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        s += luma(data, (y * W + x) * 4);
        n++;
      }
    }
    return n ? s / n : null;
  };
  const l = mean(-0.45);
  const r = mean(0.45);
  if (l === null || r === null) return null;
  const sideRatio = Math.min(l, r) / Math.max(1, l, r);
  const t = THRESHOLDS.lighting;
  return {
    sideRatio,
    verdict: sideRatio < t.failRatio ? 'fail' : sideRatio < t.passRatio ? 'uncertain' : 'pass',
  };
}

/* ----------------------------------------------------------------- crown */

/**
 * Top of the head (hair included) from the person mask, searched in a band above the face.
 * Returns null when the mask reaches the top edge or looks implausible; callers then fall back
 * to the landmark estimate.
 */
export function crownFromMask(
  mask: PersonMask,
  size: { w: number; h: number },
  centerX: number,
  halfWidth: number,
  foreheadY: number,
  faceLen: number,
): number | null {
  const sx = mask.width / size.w;
  const sy = mask.height / size.h;
  const x0 = Math.max(0, Math.floor((centerX - halfWidth) * sx));
  const x1 = Math.min(mask.width - 1, Math.ceil((centerX + halfWidth) * sx));
  const yMax = Math.min(mask.height - 1, Math.floor(foreheadY * sy));
  let top = Infinity;
  for (let x = x0; x <= x1; x++) {
    for (let y = 0; y <= yMax; y++) {
      if ((mask.data[y * mask.width + x] ?? 0) >= 128) {
        top = Math.min(top, y);
        break;
      }
    }
  }
  if (!Number.isFinite(top) || top <= 1) return null;
  const crown = top / sy;
  // Hair more than 0.8 face lengths above the forehead is more likely a mask error.
  if (crown < foreheadY - faceLen * 0.8) return null;
  return crown;
}
