# Architecture

## Overview
Next.js (App Router) static export (`output: 'export'`) served as plain files by Caddy on one Oracle Always Free
Ampere VM. No Node server, database, GPU or photo endpoint. Every photo operation runs in the browser.
The single server-side piece (owner request, Dec 3 2026) is the photos-processed counter: a standard-library
Python service on 127.0.0.1:8787 that stores one integer, proxied by Caddy at `/api/photos-processed`.

```
Browser ── HTTPS ──> Caddy (static files, security headers, TLS) ── out/ release directory
                       └─ /api/photos-processed ──> portpose-counter (loopback, one number on disk)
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

## Photos processed counter
- Hero shows `4397 + server count` (`src/lib/photoCounter.ts`, `src/components/home/PhotosProcessed.tsx`); the
  static HTML carries 4,397, the client reads the count on load and every 30 s while visible, and never shows a
  lower number than before. Unavailable or invalid answers keep the figure as it is.
- A successful download (or share) sends one empty `POST /api/photos-processed` with `X-PortPose-Event: download`,
  once per loaded photo (keyed on the load generation). Fire and forget: it never blocks or delays the download.
- Server (`deploy/server/portpose-counter`, `portpose-counter.service`): GET returns `{"count": N}`; POST adds one
  only with the event header and no body. The custom header forces a CORS preflight that is never approved, so
  other sites cannot raise the count from a visitor's browser. In-memory limits: 30 per client and 2,000 in total
  per hour (429 keeps the count). No request logs, no IP on disk, atomic writes, systemd sandbox (DynamicUser,
  ProtectSystem=strict, loopback only). Tests: `pnpm test:counter`, `e2e/counter.spec.ts`.
- Local preview and e2e: `scripts/serve.mjs` answers the same path from memory (`PORTPOSE_COUNTER=off` for 503).

## Privacy controls
- CSP `connect-src 'self'` blocks any network transfer of photo data or model telemetry to other origins.
- The only same-origin request that is not a static GET is the empty counter POST; e2e flags any other
  method, any body and any unexpected query (`e2e/helpers.ts`).
- Inline bootstrap scripts allowed by SHA-256 hashes computed from the build (`scripts/headers.mjs`), no `unsafe-inline` scripts.
- No localStorage, IndexedDB or Cache API use for photo data (e2e asserts empty storage after a full flow).
- Clear/choose another photo closes the ImageBitmap, frees pyramid canvases and revokes object URLs.

## Models
- MediaPipe Tasks Vision 1.2.3 (pinned). WASM runtime copied from node_modules into `public/mediapipe/wasm/` by
  `scripts/copy-mediapipe.mjs` (predev/prebuild), which also verifies model SHA-256 checksums.
- Face Landmarker (float16 v1, `numFaces: 2`) runs once per photo after the editor is already usable. Landmarks
  give eye line, roll, chin and an estimated crown (`src/lib/vision/face.ts`); `suggestTransform` places the head
  in the middle of the profile ranges. Failure leaves the full manual flow (A4).
- Face Landmarker also returns blendshapes and the head-pose matrix (v1.3.0) for the photo checks.
- Selfie Segmenter (square 256 x 256, float16 v1) gives the person mask for the top of the hair (auto-position and
  head size), the background check on the final file, and the white background copy in Custom.
  Confidence mask with a soft smoothstep edge; the original pixels are composited onto solid white at render time
  from the preserved original (`drawInto`). Obviously failed masks (under 3 % or over 97 % coverage) are rejected.
- Both run on the main thread with inputs bounded to 1024 px (face about 1.3 s first run including WASM compile,
  segmentation about 0.5 s on a desktop CPU). A worker was not used because the MediaPipe web tasks load their
  runtime with classic scripts; inference on bounded inputs is short and the UI shows progress and cancel.
- Telemetry: see LICENSES/MODELS.md. A same-origin network guard and CSP stop MediaPipe's usage logger.

## Checks (v1.3.0, see docs/VALIDATION.md)
- File checks (blocking): decode, type, pixel size, byte limit, compression guard, density, metadata (`verify.ts`).
- Photo checks on the decoded final JPEG (blocking for U.S. profiles): one face, head size, eye position, level,
  facing the camera, eyes open, expression, glasses, background, lighting, sharpness, exposure
  (`src/lib/vision/measure.ts`, `candidate.ts`, policy in `src/lib/validation.ts`).
- Declarations (required for U.S. profiles): recency, no edits, head covering.
- One decision, `decide()`, gates Download and Share; the preview is a canvas until release.
- Live framing guidance in Adjust still uses `src/lib/checks.ts` (advisory).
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
