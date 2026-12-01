/**
 * Converts MediaPipe Face Landmarker output (478 normalised landmarks per face) into the
 * geometry PortPose needs. Pure, so it is unit tested without the model.
 * Indices: 10 upper forehead, 152 chin, 234/454 face sides, 468/473 iris centres
 * (fallback: eye corners 33/133 and 362/263).
 */
export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export interface FaceGeometry {
  centerX: number;
  eyeY: number;
  /** Estimated top of head including hair (landmarks stop at the forehead). */
  crownY: number;
  chinY: number;
  rollDeg: number;
  eyeLeft: { x: number; y: number };
  eyeRight: { x: number; y: number };
  box: { x: number; y: number; w: number; h: number };
}

/** Chin-to-forehead distance is about 82 % of chin-to-crown for most adults; hair varies, so it is an estimate. */
export const CROWN_FACTOR = 1.22;

function avg(pts: Landmark[]): Landmark {
  const n = pts.length || 1;
  return { x: pts.reduce((a, p) => a + p.x, 0) / n, y: pts.reduce((a, p) => a + p.y, 0) / n };
}

export function faceGeometry(lm: Landmark[], width: number, height: number): FaceGeometry | null {
  const at = (i: number) => lm[i];
  const p10 = at(10);
  const p152 = at(152);
  const p234 = at(234);
  const p454 = at(454);
  if (!p10 || !p152 || !p234 || !p454) return null;
  const irisR = at(468);
  const irisL = at(473);
  const e1 = irisR ?? avg([at(33)!, at(133)!].filter(Boolean));
  const e2 = irisL ?? avg([at(362)!, at(263)!].filter(Boolean));
  // image-left eye first
  const [a, b] = e1.x <= e2.x ? [e1, e2] : [e2, e1];
  const px = (p: Landmark) => ({ x: p.x * width, y: p.y * height });
  const eyeLeft = px(a);
  const eyeRight = px(b);
  const chin = px(p152);
  const brow = px(p10);
  const eyeY = (eyeLeft.y + eyeRight.y) / 2;
  const crownY = chin.y - (chin.y - brow.y) * CROWN_FACTOR;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of lm) {
    minX = Math.min(minX, p.x * width);
    maxX = Math.max(maxX, p.x * width);
    minY = Math.min(minY, p.y * height);
    maxY = Math.max(maxY, p.y * height);
  }
  return {
    centerX: (eyeLeft.x + eyeRight.x) / 2,
    eyeY,
    crownY,
    chinY: chin.y,
    rollDeg: (Math.atan2(eyeRight.y - eyeLeft.y, eyeRight.x - eyeLeft.x) * 180) / Math.PI,
    eyeLeft,
    eyeRight,
    box: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
  };
}
