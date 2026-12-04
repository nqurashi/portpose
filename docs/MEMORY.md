# Decisions and handoff state

- 2026-12-01: Tool lives at `/create/` (own route) so the homepage stays light; nav "Create Photo" links there.
- Visa minimum 54,000 B is PortPose-derived from the 20:1 ratio, not a published minimum.
- Non-passport outputs carry JFIF aspect-only density (units 0, 1:1); passport carries 300 ppi; EXIF always stripped.
- EXIF orientation: a 2x1 probe image detects whether the browser applies orientation; manual fallback otherwise.
- Output edge anti-aliasing avoided by a ~1 px overscan around the image centre (coverage is clamped).
- Passport eye band uses 56.25..68.75 % from bottom (1 1/8 to 1 3/8 in), shown as an adjustable guide only.
- Referral link rel is `noopener sponsored` (not noreferrer) so the destination can see the origin; UTM is fixed.
- State Department pages block automated fetches (Cloudflare); source URLs come from the owner's v3 document (checked 2026-11-30).
- 2026-12-01 (M2): Custom copy from a U.S. profile keeps the current framing (marked edited, so it is not auto-repositioned).
- Auto-position runs when faces arrive or the format changes, only while the user has not adjusted the framing.
- Crown estimate: chin-to-forehead x 1.22. Labelled as an estimate in the UI.
- Background mask is discarded on restore, on switching to a U.S. profile and on a new photo.
- E2E uses `window.__PORTPOSE_E2E_MASK__` (set only by Playwright init scripts) to get a deterministic mask for
  synthetic fixtures; real segmentation was verified manually with public-domain NASA portraits kept outside the repo.
- Spec labels containing an em dash are written with a colon (owner preference: no em dashes anywhere).
- 2026-12-01 (M3): Zod runs with `z.config({ jitless: true })`; otherwise its `Function('')` probe is reported as a
  blocked eval under the strict CSP (no `unsafe-eval`).
- `scripts/serve.mjs` recomputes CSP hashes when `out/index.html` changes; a stale preview server previously blocked
  inline scripts after a rebuild (seen in an owner Lighthouse run). Production gets `headers.caddy` per release.
- Releases carry the previous release's own `_next/static` files so tabs opened before a switch keep working; rehearsed.
- `/create/` reserves one screen of height while the client-only tool loads (CLS was 0.48 from the footer jumping).
- Single-column `.grid` defaults to `minmax(0,1fr)` and body text uses `1rem` so 200 % text size does not overflow.
- Production Caddy is the official apt package (2.11.9 at release); the Docker rehearsal pins `caddy:2.11.9-alpine`.
- 2026-12-03 (v1.2.0): owner asked for a live photos-processed count from 4,397. A global live number needs server
  state, so one loopback counter service was added (Python stdlib, Ubuntu ships python3; no Node on the server).
  Same origin keeps CSP `connect-src 'self'`. Counts once per loaded photo on download or share. Base 4,397 lives
  in `src/lib/photoCounter.ts`; the server stores only increments.
- HSTS is `max-age=31536000` without includeSubDomains or preload until the owner confirms every subdomain uses HTTPS.
- 2026-12-04 (v1.3.0): owner validation policy (Dec 3) implemented. Photo checks run on the decoded final JPEG, not
  the source, so the released bytes are the checked bytes. Thresholds calibrated on the owner's 2 photos plus 72
  generated faces kept outside the repo (docs/VALIDATION.md). Uncertain estimates can be resolved by a labelled
  user check; failed checks cannot. E2E uses `window.__PORTPOSE_E2E_VISION__` for deterministic results.

## Handoff state (v1.0.0)
- Code complete for the v3 scope. Release gates, accessibility suite and deployment rehearsal pass (docs/acceptance/).
- Live deploy waits for Oracle and DNS access; steps in docs/DEPLOYMENT.md.
- Owner items: real-device tester (A7), consented photo set (A3), GoDaddy DNS switch, governing law for Terms.
- Owner contact (shown on site): Katy, Texas, USA; contact@portpose.com; WhatsApp +1 346 606 7575.
