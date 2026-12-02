# Releases

Every deployment maps to a tag. Record the deployed commit and date here after `deploy/check-live.sh` passes.

| Tag | Commit | Date | Deployed | Notes |
|---|---|---|---|---|
| v1.0.0 | see `git rev-list -n 1 v1.0.0` | 2026-12-01 | Not yet: Oracle and DNS access pending | First release: U.S. visa, U.S. passport 2 x 2 in, Custom (with white background copy), hero banner, face guidance, estimated checks, review checklist. |

## v1.0.0
- Formats: `us-visa` 1.0.0, `us-passport-2in` 1.0.0, `custom` 1.0.0 (rules checked 2026-11-30).
- Models: MediaPipe Tasks Vision 1.2.3, Face Landmarker float16 v1, Selfie Segmenter float16 v1 (checksums in `LICENSES/MODELS.md`).
- Evidence: [acceptance/README.md](acceptance/README.md).
- Known limits: real-device results (A7), consented photo review (A3), live hosting checks (A10) pending owner access.
