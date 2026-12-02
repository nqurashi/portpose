'use client';
/**
 * On-demand, self-hosted MediaPipe models. Nothing here runs until a photo is loaded
 * (face guidance) or the user asks for a white background (segmentation).
 * Inputs are bounded (max 1024 px) so phones stay responsive. Pixels never leave the device.
 */
import type { FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision';
import { installNetworkGuard } from './guard';
import { faceGeometry, type FaceGeometry } from './face';

export const MEDIAPIPE = {
  wasmBase: '/mediapipe/wasm',
  faceModel: '/mediapipe/models/face_landmarker-float16-v1.task',
  segmenterModel: '/mediapipe/models/selfie_segmenter-float16-v1.tflite',
} as const;

const MAX_ANALYSIS_PX = 1024;

let fileset: Promise<
  Awaited<ReturnType<typeof import('@mediapipe/tasks-vision').FilesetResolver.forVisionTasks>>
> | null = null;
let face: Promise<FaceLandmarker> | null = null;
let segmenter: Promise<ImageSegmenter> | null = null;

async function vision() {
  installNetworkGuard();
  const mod = await import('@mediapipe/tasks-vision');
  fileset ??= mod.FilesetResolver.forVisionTasks(MEDIAPIPE.wasmBase);
  return { mod, files: await fileset };
}

function retryable<T>(p: Promise<T>, reset: () => void): Promise<T> {
  return p.catch((e) => {
    reset();
    throw e;
  });
}

export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  face ??= retryable(
    (async () => {
      const { mod, files } = await vision();
      return mod.FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MEDIAPIPE.faceModel, delegate: 'CPU' },
        runningMode: 'IMAGE',
        // At least two faces so a second person can be noticed; one result does not prove one person.
        numFaces: 2,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
      });
    })(),
    () => {
      face = null;
      fileset = null;
    },
  );
  return face;
}

export function loadSegmenter(): Promise<ImageSegmenter> {
  segmenter ??= retryable(
    (async () => {
      const { mod, files } = await vision();
      return mod.ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: MEDIAPIPE.segmenterModel, delegate: 'CPU' },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    })(),
    () => {
      segmenter = null;
      fileset = null;
    },
  );
  return segmenter;
}

/** Downscaled copy of the source for analysis, plus the scale back to source pixels. */
function analysisCanvas(src: ImageBitmap) {
  const k = Math.min(1, MAX_ANALYSIS_PX / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * k));
  c.height = Math.max(1, Math.round(src.height * k));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { canvas: c, k };
}

export interface FaceDetection {
  faces: FaceGeometry[];
}

/** Detect faces; geometry is returned in source pixel coordinates. */
export async function detectFaces(src: ImageBitmap): Promise<FaceDetection> {
  const model = await loadFaceLandmarker();
  const { canvas } = analysisCanvas(src);
  try {
    const res = model.detect(canvas);
    const faces = res.faceLandmarks
      .map((lm) => faceGeometry(lm, src.width, src.height))
      .filter((f): f is FaceGeometry => f !== null);
    return { faces };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Person mask at analysis resolution: alpha = person confidence (smoothed),
 * drawn later at source size. Uses only the model's confidence, never generated pixels.
 */
export async function segmentPerson(src: ImageBitmap): Promise<HTMLCanvasElement> {
  // Test seam: Playwright sets this flag via an init script to get a deterministic mask
  // for synthetic fixtures (no real people are committed). Never set by the app itself.
  if ((globalThis as { __PORTPOSE_E2E_MASK__?: boolean }).__PORTPOSE_E2E_MASK__) return ellipseMask(src);
  const model = await loadSegmenter();
  const { canvas } = analysisCanvas(src);
  try {
    const res = model.segment(canvas);
    const conf = res.confidenceMasks?.[0];
    if (!conf) throw new Error('No mask');
    const data = conf.getAsFloat32Array();
    const mask = document.createElement('canvas');
    mask.width = conf.width;
    mask.height = conf.height;
    const mctx = mask.getContext('2d', { willReadFrequently: true });
    if (!mctx) throw new Error('Canvas unavailable');
    const img = mctx.createImageData(mask.width, mask.height);
    for (let i = 0; i < data.length; i++) {
      // smoothstep(0.35, 0.65) keeps soft, natural edges without inventing detail
      const t = Math.min(1, Math.max(0, ((data[i] ?? 0) - 0.35) / 0.3));
      img.data[i * 4 + 3] = Math.round(t * t * (3 - 2 * t) * 255);
    }
    mctx.putImageData(img, 0, 0);
    res.close();
    return mask;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Fraction of the mask that is person (used to detect obviously failed masks). */
export function maskCoverage(mask: HTMLCanvasElement): number {
  const ctx = mask.getContext('2d');
  if (!ctx) return 0;
  const { data } = ctx.getImageData(0, 0, mask.width, mask.height);
  let on = 0;
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 127) on++;
  return on / (data.length / 4);
}

function ellipseMask(src: ImageBitmap): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = Math.max(1, Math.round((256 * src.height) / src.width));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(c.width / 2, c.height * 0.55, c.width * 0.3, c.height * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  return c;
}
