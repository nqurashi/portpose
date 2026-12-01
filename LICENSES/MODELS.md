# Bundled models and runtime

All files are self-hosted from portpose.com and loaded only on demand. Checksums are verified by
`scripts/copy-mediapipe.mjs` before every dev and build run.

| Component | File (public/) | Source | Version | SHA-256 | Licence |
|---|---|---|---|---|---|
| MediaPipe Tasks Vision (JS + WASM runtime) | `mediapipe/wasm/vision_wasm_internal.{js,wasm}` (copied from node_modules at build) | npm `@mediapipe/tasks-vision` | 1.2.3 (pinned) | from lockfile integrity | Apache-2.0 |
| Face Landmarker | `mediapipe/models/face_landmarker-float16-v1.task` | storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/ | float16 v1 | 64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff | Apache-2.0 |
| Selfie Segmenter (square, 256 x 256) | `mediapipe/models/selfie_segmenter-float16-v1.tflite` | storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/ | float16 v1 | 191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b | Apache-2.0 |

Licence text: [Apache-2.0.txt](Apache-2.0.txt). Copyright The MediaPipe Authors (Google LLC).

## Limitations (from the model cards)
- The selfie segmentation model can miss thin features (hair strands, glasses frames) and edges are not
  pixel-perfect. PortPose shows a zoomable before/after view, a restore action and an edited-output label.
- Face landmarks stop at the forehead; PortPose estimates the top of the head and labels it as an estimate.

## Telemetry
MediaPipe Tasks Vision 1.2.3 contains a usage logger that posts metrics to `https://odml.pa.googleapis.com/v1/log`
every 60 seconds. PortPose prevents this with:
1. `installNetworkGuard()` (`src/lib/vision/guard.ts`): any cross-origin `fetch` or `sendBeacon` from the page is
   refused before the models load, so the logger fails once and stops its timer.
2. CSP `connect-src 'self'` from the server.
3. e2e tests asserting no request leaves localhost during a full flow with models loaded.

## Fonts
Inter variable (latin subset), SIL Open Font License 1.1: [Inter-OFL-1.1.txt](Inter-OFL-1.1.txt).

## Icons
lucide-react (ISC licence), bundled as tree-shaken React components.
