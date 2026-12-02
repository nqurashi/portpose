# Releases

Every deployment maps to a tag. Record the deployed commit and date here after `deploy/check-live.sh` passes.

| Tag | Commit | Date | Deployed | Notes |
|---|---|---|---|---|
| v1.1.2 | (main) | 2026-12-03 | https://portpose.com | Share links in the header (WhatsApp, Facebook, Instagram, X, LinkedIn, Reddit, Discord, Snapchat). Includes v1.1.1. |
| v1.1.1 | 783f3d0 | 2026-12-03 | not deployed alone (shipped in v1.1.2) | Editor sideways drag, sky blue header and footer, hero banner back beside the text, camera capture fix. |
| v1.1.0 | d4091ad | 2026-12-02 | https://portpose.com, check-live passed 2026-12-02 | Owner feedback: banner artwork, navy header and footer, margins, logo, contact details, webcam option. |
| v1.0.0 | 8f8c3d0 | 2026-12-01 | Oracle preview 2026-12-02 | First release: U.S. visa, U.S. passport 2 x 2 in, Custom (with white background copy), hero banner, face guidance, estimated checks, review checklist. |

## v1.1.2
- Share row above the header: WhatsApp, Facebook, Instagram, X, LinkedIn, Reddit, Discord, Snapchat (owner request). Plain links in a new tab sharing https://portpose.com/; no scripts or widgets. Instagram and Discord have no web share link, so the link is copied to the clipboard and the site opens. Glyphs from Simple Icons (CC0), LinkedIn drawn as a plain "in".

## v1.1.1
- Editor: dragging (or arrow keys) past the photo edge now zooms in just enough for the move, so a portrait phone photo can be moved side to side in the square frame. Clamping still keeps the frame fully covered; nothing is padded or invented.
- Header and footer sky blue (#87CEEB) with navy text (owner request).
- Hero banner back in the right column beside the headline on wide screens (owner request); below the text on phones.
- Webcam dialog enables Capture only after the first video frame (an early click was ignored).
- Profiles unchanged.

## v1.1.0
- Hero banner uses the owner's F1VisaExperts artwork; whole banner is a link (fixed UTM, new tab).
- Navy header and footer, wider side margins, owner logo and favicons, contact details (footer, About, Privacy, Terms).
- Webcam capture on computers; phones keep the native camera input. Profiles unchanged (all 1.0.0).

## v1.0.0
- Formats: `us-visa` 1.0.0, `us-passport-2in` 1.0.0, `custom` 1.0.0 (rules checked 2026-11-30).
- Models: MediaPipe Tasks Vision 1.2.3, Face Landmarker float16 v1, Selfie Segmenter float16 v1 (checksums in `LICENSES/MODELS.md`).
- Evidence: [acceptance/README.md](acceptance/README.md).
- Known limits: real-device results (A7), consented photo review (A3), live hosting checks (A10) pending owner access.
