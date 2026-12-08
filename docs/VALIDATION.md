# Photo validation (v1.3.0)

Implements the owner document "PortPose Photo Validation Policy and Developer Action Plan" (v1.0, Dec 3 2026).
For U.S. formats PortPose withholds every final export until the current file meets all required checks.

## D01: scope inventory and reproduction
- Profiles offered: `us-visa` (600 x 600 JPEG, 54,000 to 240,000 B, 20:1), `us-passport-2in` (600 x 600 JPEG,
  300 ppi, for the printed 2 x 2 in application), `custom` (no government rules). Online passport renewal is not
  offered (it would need its own profile; see the owner document, section 4).
- Entry points: file upload and camera capture (webcam dialog on computers, native camera input on phones). Both
  produce the same decoded, orientation-corrected bitmap, so they share one validation path (AT01).
- Export actions: Download JPEG and, on phones, Save to Photos or share. No print sheet exists.
- Before v1.3.0: only file checks blocked. Photo content was estimated (advisory) and background, glasses,
  expression and shadows were unmeasured checkboxes that did not gate download. The preview was an `<img>` of a
  blob URL, so it could also be saved with a long press or "Save image as".
- Reference case PP-CASE-001 (owner's iPhone and laptop photos, kept private, not in the repo): v1.2.0 let both
  be downloaded. The supplied 36,710 B WebP is not a PortPose export (PortPose writes JPEG only); it is most likely
  a saved preview or a messaging app conversion. Nothing points to an iPhone-specific cause.
- v1.3.0 result for both photos (U.S. visa and U.S. passport): "Retake required", download and share absent,
  preview locked. Glasses: detected (Blocked). Background: not plain white (Blocked). Eyes: "Glasses or reflections
  prevent us from checking both eyes" (not "closed"). Laptop photo: also blurry (Blocked). iPhone photo: also
  head tilted back, camera below the face (Blocked).

## How it works
1. The final candidate JPEG is encoded and its file checks run (`src/lib/photo/export.ts`, `verify.ts`).
2. The exact bytes are decoded again and analysed on the device (`analyzeCandidate`, `src/lib/vision/models.ts`):
   Face Landmarker with blendshapes and head-pose matrix, Selfie Segmenter for the person mask. A 30 s timeout or
   any model error leaves every required check "Unable to assess reliably" with Retry.
3. Pure measurements (`src/lib/vision/measure.ts`, `candidate.ts`) and the policy (`src/lib/validation.ts`) turn
   them into one result per profile check and one decision, `decide()`, the only export gate.
4. The download link, its object URL and the share button exist only while `canRelease` is true; every save
   handler checks the decision again at click time.
5. Results are tagged with the job key (photo version, profile, profile version, analysis version, size,
   background, crop). Any change discards the file, its checks and the user's estimate reviews. Declarations are
   bound to photo, profile and profile version.

## Statuses and overall state
| Result | Label | Resolves by |
|---|---|---|
| pass | Meets this check | Checked automatically |
| fail, framing | Needs attention | Adjust (zoom, move, straighten) |
| fail, capture | Blocked: fix required | Retake |
| uncertain | Unable to assess reliably | Retake, or (where offered) the user's own check, labelled "You confirmed" |
| unavailable | Unable to assess reliably | Retry |
| exception | Meets this check | Supported exception, labelled as such |

Overall: Checking photo, Retake required, Could not verify, Adjustment required, Your confirmation needed,
"Required PortPose checks passed. Ready to download." A failed check can never be confirmed away; only uncertain
estimates offer a review box. Custom files show the same estimates as guidance and are not locked.

## Rule record and check mapping (both U.S. profiles, version 1.1.0, all blocking)
| Check | Method | Thresholds |
|---|---|---|
| singleFace | Face Landmarker, up to 2 faces | exactly 1 |
| headHeight | chin landmark to top of hair from the person mask (landmark estimate as fallback) | profile `framing` |
| eyeLine | iris centres; centring within 5 % | profile `framing` |
| tilt | eye line roll | 5 degrees (fix: Straighten) |
| pose | head-pose matrix, pitch measured from the model's +3 degree bias | pass 10, fail pitch 16 / yaw 15 |
| eyesOpen | blendshapes eyeBlink, gaze | pass below 0.35, fail above 0.6; gaze above 0.6 uncertain |
| expression | blendshape jawOpen | pass below 0.2, fail above 0.35 |
| eyewear | thin continuous line across the nose bridge in a face-aligned patch | detected 55, or 38 with 1.2 x skin texture; possible 30 |
| background | every background pixel (mask), white share, edges, 6 x 6 grid for local objects | see `THRESHOLDS.background` |
| shadows | cheek luma ratio | fail below 0.55, pass from 0.7 |
| sharpness, exposure | Laplacian variance and luma on the face box | `STAT_THRESHOLDS` |
| recency, noEdits, headwear | user declaration (pixels cannot show them) | required |

Exceptions (profile `exceptions`, profiles 1.2.0, Dec 8 2026): passport `infant` resolves `eyesOpen` only when a baby's
eyes are partly open (blink up to `infantClosedAbove` 0.85; closed eyes and older children stay blocked). Visa has no
supported child exception: babies and toddlers need open eyes, and the child toggle unlocks nothing (the reason is shown). Medical glasses
are not supported: the photo is not released and the reason is shown. Sources: profile `sources` (checked
2026-11-30; owner rechecked Dec 3). `ANALYSIS_VERSION` in `measure.ts` changes with any threshold.

## Calibration
Run locally on 74 images, none committed: the owner's 2 reference photos and 72 synthetic generated faces (no real
people; varied age, skin tone, hair, 8 with glasses), plus composites of those faces on flat, gradient, cream,
light grey and dim white walls, a shadowed wall and a wall with a picture frame.
- Glasses: 10 of 10 detected (both reference photos, thin metal frames), 0 of 64 false detections, 1 "possible"
  (strong nose texture, user review).
- Background: all 5 plain wall variants pass for all faces; the frame and shadow fail wherever visible; 67 of 72
  original generated backgrounds fail, the 5 that pass are plain light walls; both reference photos fail.
- In-app flow on 6 white-wall controls: 5 reach "Your confirmation needed" with no failed check, then release; the
  one with glasses is blocked.
- Limits: a small, partly synthetic set. Thresholds lean towards asking the user (uncertain) rather than passing.
  Needs the consented real-photo set (A3) and real phones (A7) to tune further.

## Acceptance tests
Unit: `tests/unit/validation.test.ts`. E2E: `e2e/validation.spec.ts` plus updated specs; synthetic fixtures use
`window.__PORTPOSE_E2E_VISION__` (set only by Playwright) for deterministic results, and the real-model path is
tested in `e2e/m2.spec.ts` (locked) and `e2e/a11y.spec.ts` (models blocked: Could not verify).
AT01 shared path; AT02 reference case (unit, e2e, manual with the owner photos); AT03 pending; AT04 model failure
and retry; AT05 existing file checks; AT06 to AT08 new photo, crop, format; AT09 keyboard and every save path;
AT10 checks run on the decoded final bytes; AT11 and AT12 permitted adjustments only (no appearance edits exist);
AT13 declarations; AT14 child exception; AT15 unsupported medical exception; AT16 no network or storage (existing
privacy e2e); AT18 calibration above; AT19 and AT20 need real devices and assistive technology (owner items);
AT17 not applicable (no drafts).
