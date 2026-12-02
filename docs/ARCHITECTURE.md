# Architecture

## Overview
Next.js (App Router) static export (`output: 'export'`) served as plain files by Caddy on one Oracle Always Free
Ampere VM. No Node server, database, API, GPU or photo endpoint. Every photo operation runs in the browser.

```
Browser ── HTTPS ──> Caddy (static files, security headers, TLS) ── out/ release directory
  └─ File picker / camera -> decode (orientation once) -> ImageBitmap (memory only)
     -> transform (scale, offset, quarter turns, fine rotate; clamped so output is fully covered)
     -> canvas render from original -> JPEG quality search -> metadata strip + JFIF density
     -> independent decode + byte verification -> Blob URL download
```

## Modules
- `src/lib/profiles`: Zod schema; profiles parsed at import, so an invalid rule fails tests and build.
- `src/lib/photo/input.ts`: magic-byte sniffing, 20 MB / 24 MP / min side limits, SVG/GIF/WebP/APNG rejection.
- `src/lib/photo/jpeg.ts`: segment parser, frame size, EXIF orientation, JFIF density writer, metadata stripping (keeps ICC and Adobe APP14), pixels copied verbatim.
- `src/lib/photo/geometry.ts`: transform math, cover clamping under rotation, face-based framing suggestion.
- `src/lib/photo/encode.ts`: quality search over the same rendered pixels for byte windows.
- `src/lib/photo/export.ts` + `verify.ts`: export pipeline and exact checks on the final bytes; policy guard blocks an edited background under a U.S. profile.
- `src/lib/photo/browser.ts`: decode with an orientation probe (applies EXIF exactly once), half-step downscale pyramid, shared `drawInto` for preview and export, opacity check, `toBlob` encode.
- `src/components/tool`: pure reducer (`state.ts`) plus step components.

## Privacy controls
- CSP `connect-src 'self'` blocks any network transfer of photo data or model telemetry to other origins.
- Inline bootstrap scripts allowed by SHA-256 hashes computed from the build (`scripts/headers.mjs`), no `unsafe-inline` scripts.
- No localStorage, IndexedDB or Cache API use for photo data (e2e asserts empty storage after a full flow).
- Clear/choose another photo closes the ImageBitmap, frees pyramid canvases and revokes object URLs.

## Models
- MediaPipe Tasks Vision 1.2.3 (pinned). WASM runtime copied from node_modules into `public/mediapipe/wasm/` by
  `scripts/copy-mediapipe.mjs` (predev/prebuild), which also verifies model SHA-256 checksums.
- Face Landmarker (float16 v1, `numFaces: 2`) runs once per photo after the editor is already usable. Landmarks
  give eye line, roll, chin and an estimated crown (`src/lib/vision/face.ts`); `suggestTransform` places the head
  in the middle of the profile ranges. Failure leaves the full manual flow (A4).
- Selfie Segmenter (square 256 x 256, float16 v1) runs only when the user asks for a white background in Custom.
  Confidence mask with a soft smoothstep edge; the original pixels are composited onto solid white at render time
  from the preserved original (`drawInto`). Obviously failed masks (under 3 % or over 97 % coverage) are rejected.
- Both run on the main thread with inputs bounded to 1024 px (face about 1.3 s first run including WASM compile,
  segmentation about 0.5 s on a desktop CPU). A worker was not used because the MediaPipe web tasks load their
  runtime with classic scripts; inference on bounded inputs is short and the UI shows progress and cancel.
- Telemetry: see LICENSES/MODELS.md. A same-origin network guard and CSP stop MediaPipe's usage logger.

## Checks
- Exact (blocking): decode, type, pixel size, byte limit, compression guard, density, metadata (`verify.ts`).
- Estimates (advisory): one person, head size, eye position, tilt, sharpness, lighting (`src/lib/checks.ts`).
- User review (not measured): background, eyewear, expression, shadows, recency, no edits.
- Labels: Meets this check, Needs attention, Unable to assess reliably, Blocked: fix required.

## Release and hosting
- `pnpm build` writes `out/` and `out/version.json` (version, tag, commit, build time, profile versions).
- `scripts/package-release.sh` packages `site/`, `headers.caddy` (CSP hashes for that build) and `MANIFEST.sha256`.
- On the VM, `portpose-release` verifies, carries the previous release's fingerprinted assets, switches the `current`
  symlink atomically and reloads Caddy; rollback switches back. Full guide: [DEPLOYMENT.md](DEPLOYMENT.md).

## Costs
Target $0: Oracle Always Free VM (1 OCPU, 4 GB, 50 GB boot), Caddy with free certificates, the registrar's existing DNS,
no paid APIs or models. GitHub Actions: one job per push or PR (about 5 min), read-only permissions, 3-day artifact
retention, no deployment secrets. Details and limits: [DEPLOYMENT.md](DEPLOYMENT.md) section 10.
