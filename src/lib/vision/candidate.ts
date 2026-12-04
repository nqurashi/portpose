/**
 * Measurements of the final candidate file (decoded from the exact JPEG bytes that would be
 * released). Pure: the browser layer supplies pixels, landmarks and the person mask.
 */
import { imageStats, type ImageStats } from '@/lib/photo/analysis';
import { faceGeometry, type FaceGeometry, type Landmark } from './face';
import {
  ANALYSIS_VERSION,
  backgroundMeasure,
  crownFromMask,
  eyeMeasure,
  glassesMeasure,
  alignedPatch,
  headPose,
  lightingMeasure,
  mouthVerdict,
  type BackgroundMeasure,
  type Blendshapes,
  type EyeMeasure,
  type GlassesMeasure,
  type HeadPose,
  type LightingMeasure,
  type PersonMask,
  type Pixels,
  type Verdict,
} from './measure';

export interface RawFace {
  /** Normalised 0..1 landmarks, as MediaPipe returns them. */
  landmarks: Landmark[];
  blendshapes: Blendshapes | null;
  matrix: number[] | null;
}

export interface CandidateRaw {
  pixels: Pixels;
  faces: RawFace[];
  /** null when the segmenter could not run: background is then unavailable, never passed. */
  mask: PersonMask | null;
}

export interface FaceMeasures {
  headPct: number;
  eyeFromBottomPct: number;
  rollDeg: number;
  centerOffsetPct: number;
  crownCut: boolean;
  chinCut: boolean;
  crownFrom: 'mask' | 'estimate';
  pose: HeadPose | null;
  eyes: EyeMeasure | null;
  mouth: { jawOpen: number; verdict: Verdict } | null;
  glasses: GlassesMeasure | null;
  lighting: LightingMeasure | null;
  stats: ImageStats;
}

export interface CandidateMeasures {
  version: string;
  width: number;
  height: number;
  faceCount: number;
  face: FaceMeasures | null;
  background: BackgroundMeasure | null;
}

function faceMeasures(raw: RawFace, g: FaceGeometry, px: Pixels, mask: PersonMask | null): FaceMeasures {
  const W = px.width;
  const H = px.height;
  const lm = raw.landmarks;
  const foreheadY = (lm[10]?.y ?? 0) * H;
  const faceLen = g.chinY - foreheadY;
  const maskCrown = mask
    ? crownFromMask(mask, { w: W, h: H }, g.centerX, g.box.w * 0.35, foreheadY, faceLen)
    : null;
  // The mask sees the real top of the hair; the landmark estimate is the fallback.
  const crownY = maskCrown ?? g.crownY;
  const eyeY = (g.eyeLeft.y + g.eyeRight.y) / 2;
  const patch = alignedPatch(px, g.eyeLeft, g.eyeRight);
  return {
    headPct: ((g.chinY - crownY) / H) * 100,
    eyeFromBottomPct: ((H - eyeY) / H) * 100,
    rollDeg: g.rollDeg,
    centerOffsetPct: ((g.centerX - W / 2) / W) * 100,
    crownCut: crownY < 0,
    chinCut: g.chinY > H,
    crownFrom: maskCrown === null ? 'estimate' : 'mask',
    pose: raw.matrix ? headPose(raw.matrix) : null,
    eyes: raw.blendshapes ? eyeMeasure(raw.blendshapes) : null,
    mouth: raw.blendshapes ? mouthVerdict(raw.blendshapes) : null,
    glasses: patch ? glassesMeasure(patch) : null,
    lighting: lightingMeasure(px, g.eyeLeft, g.eyeRight),
    stats: imageStats(px.data, W, H, g.box),
  };
}

export function measureCandidate(raw: CandidateRaw): CandidateMeasures {
  const { pixels: px } = raw;
  const faces = raw.faces
    .map((f) => ({ raw: f, g: faceGeometry(f.landmarks, px.width, px.height) }))
    .filter((f): f is { raw: RawFace; g: FaceGeometry } => f.g !== null)
    .sort((a, b) => b.g.box.w * b.g.box.h - a.g.box.w * a.g.box.h);
  const main = faces[0];
  return {
    version: ANALYSIS_VERSION,
    width: px.width,
    height: px.height,
    faceCount: faces.length,
    face: main ? faceMeasures(main.raw, main.g, px, raw.mask) : null,
    background: raw.mask ? backgroundMeasure(px, raw.mask) : null,
  };
}
