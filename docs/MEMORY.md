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
