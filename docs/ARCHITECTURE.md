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

## Models (M2)
MediaPipe Tasks Vision (Face Landmarker, Image Segmenter selfie model), pinned, self-hosted under `public/mediapipe/`,
loaded on demand only. Checksums and licences in `LICENSES/MODELS.md`.

## Costs
Target $0: Oracle Always Free VM, no paid APIs. GitHub Actions: one job per push/PR (about 5 min), read-only permissions, 3-day artifact retention.
