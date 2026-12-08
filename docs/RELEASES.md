# Releases

Every deployment maps to a tag. Record the deployed commit and date here after `deploy/check-live.sh` passes.

| Tag | Commit | Date | Deployed | Notes |
|---|---|---|---|---|
| v1.3.0 | c48731f | 2026-12-04 | https://portpose.com, deployed 2026-12-04; version.json and Permissions-Policy verified by hand after two flaky live-check requests (intermittent connection loss on the path to the VM, server healthy) | Automatic photo validation: U.S. downloads locked until every required check passes (owner policy, Dec 3). |
| v1.2.0 | 6ab10f2 | 2026-12-03 | https://portpose.com, counter installed (setup-counter.sh, PR #11), checks passed 2026-12-03 | Live "Free Photos Processed" counter in the hero (owner request). |
| v1.1.3 | 87372bd | 2026-12-03 | https://portpose.com, check-live passed 2026-12-03 | Code and security review fixes (14 findings). |
| v1.1.2 | (main) | 2026-12-03 | https://portpose.com | Share links in the header (WhatsApp, Facebook, Instagram, X, LinkedIn, Reddit, Discord, Snapchat). Includes v1.1.1. |
| v1.1.1 | 783f3d0 | 2026-12-03 | not deployed alone (shipped in v1.1.2) | Editor sideways drag, sky blue header and footer, hero banner back beside the text, camera capture fix. |
| v1.1.0 | d4091ad | 2026-12-02 | https://portpose.com, check-live passed 2026-12-02 | Owner feedback: banner artwork, navy header and footer, margins, logo, contact details, webcam option. |
| v1.0.0 | 8f8c3d0 | 2026-12-01 | Oracle preview 2026-12-02 | First release: U.S. visa, U.S. passport 2 x 2 in, Custom (with white background copy), hero banner, face guidance, estimated checks, review checklist. |

## v1.4.0
Search visibility (owner brief, Dec 7) and two owner fixes (Dec 8).
- New guides: `/photo-sizes/us-passport/` (paper application, 2 x 2 inch print, online renewal differs) and `/photo-sizes/us-visa/` (DS-160 upload dimensions and file size). Each opens the editor with its format selected. FAQ has 14 questions with matching FAQPage data; sitemap lists 10 pages; `/create/` heading, intro and guide links are in the static HTML (PR #15).
- Review step: "Use a new photo" scrolls up to the retake confirmation and focuses it.
- Child eyes rule per document: visa needs open eyes for babies and toddlers (the child toggle unlocks nothing); passport allows a baby's eyes to be partly open, never closed, and older children need open eyes. Profiles `us-visa` and `us-passport-2in` 1.2.0. Same rule for uploads and camera photos (tests for both).

## v1.3.0
Owner validation policy (Dec 3): no U.S. photo file is released while a required condition is unmet.
- Photo checks run on the decoded final JPEG: one face, head size (top of hair from the person mask), eye position,
  level, facing the camera, eyes open, expression, glasses, plain white background (whole background plus local
  grid), lighting, sharpness, exposure. Failures block with retake or adjust instructions; uncertain results need a
  labelled user check; model errors show "Could not verify" with Retry.
- Required declarations: taken in the last 6 months, no edits, no head covering (or religious or medical).
- One export decision gates Download and Share, checked again at click time. The preview is a canvas until release.
- Profiles `us-visa` and `us-passport-2in` 1.1.0 (all checks blocking, exceptions recorded); `custom` 1.1.0
  (guidance only, not locked). Copy updated in FAQ, Terms and Privacy.
- Reference photos: both blocked (glasses, background). Details and calibration in docs/VALIDATION.md.

## v1.2.0
Owner request (Dec 3): live count of photos processed in the hero, starting at 4,397.
- Hero: "Free Photos Processed: 4,397" plus the live count, refreshed every 30 s while the tab is visible. Shows 4,397 if the counter cannot be reached.
- A download (or Save to Photos/share) adds one, once per loaded photo, with an empty same-origin request. No photo data, file name, format or IP is sent or stored; the download never waits for it.
- Server: new `portpose-counter` service (Python standard library, loopback, one number on disk, in-memory rate limits, no logs) proxied by Caddy at `/api/photos-processed`; other `/api/` paths 404. Install with `deploy/server/setup-counter.sh`.
- Privacy notice: new "Photos processed counter" section, own "Last updated" date.
- Tests: `tests/counter/counter.test.sh` (15 checks, in CI), unit tests for the client, `e2e/counter.spec.ts`; the privacy request check allows only the empty counter POST. Verified with the real Caddyfile (Caddy 2.11.9) in Docker, including spoofed `X-Forwarded-For` being ignored.
- Profiles unchanged.

## v1.1.3
Fixes for the December 2 code and security review (BUG-01 to BUG-07, SEC-01 to SEC-04, OPS-01 to OPS-03) plus its coverage gaps.
- Photo tool: a photo load or export that finishes late can no longer replace a newer photo or download; the download, preview and checks are bound to the exact state they were built from. Camera Cancel discards a capture still encoding; Capture is disabled while encoding.
- Source opacity is checked on the original pixels before any white background is composited, and only alpha 255 passes (alpha 250 to 254 was accepted before).
- Eye-position advice now points the right way (eyes too low: move the photo up).
- Files over 20 MB are rejected from File.size before being read. The 100 px minimum side applies after decode to every format (HEIC included).
- Preview server (`scripts/serve.mjs`, not production): separator-aware and symlink-aware path containment, 400 on malformed escapes instead of crashing, GET/HEAD only, binds 127.0.0.1 by default.
- Release manager: one lock for activate, rollback and prune; archive entries limited to regular files and directories before and after extraction; manifest must list exactly the packaged files; `headers.caddy` must be the generated header block; rollback carries the outgoing release's chunks; a failed first activation leaves no `current`.
- Server bootstrap: SSH policy in `00-portpose.conf` and verified with `sshd -T` (it was `60-`, which an earlier drop-in could override).
- Tests: unit tests for the advice direction, opacity and limits; e2e regressions holding native callbacks for each race; a stricter privacy request check (same-origin bodies, methods, queries, file-name marker); camera tracks asserted ended; `tests/release/release-manager.test.sh` in CI.
- Follow-up audit (Dec 3): an export that fails for a reason a retry cannot fix (transparency, file size window) shows `Blocked: fix required` and a fix hint instead of a Try again button that would fail the same way. `deploy/check-live.sh` gives every request a time limit and retries, so a flaky network fails a check instead of hanging.
- Profiles unchanged.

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
