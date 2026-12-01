#!/usr/bin/env node
/**
 * Copies the pinned MediaPipe WASM runtime from node_modules into public/mediapipe/wasm
 * so it is self-hosted and always matches the installed JS bundle. Verifies model checksums.
 * Runs automatically before dev and build.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');
const src = path.join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const dest = path.join(root, 'public/mediapipe/wasm');
fs.mkdirSync(dest, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  fs.copyFileSync(path.join(src, f), path.join(dest, f));
}

const MODELS = {
  'face_landmarker-float16-v1.task': '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
  'selfie_segmenter-float16-v1.tflite': '191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b',
};
for (const [name, sha] of Object.entries(MODELS)) {
  const buf = fs.readFileSync(path.join(root, 'public/mediapipe/models', name));
  const got = crypto.createHash('sha256').update(buf).digest('hex');
  if (got !== sha) {
    console.error(`Model checksum mismatch for ${name}: ${got}`);
    process.exit(1);
  }
}
console.log('MediaPipe runtime copied, models verified.');
