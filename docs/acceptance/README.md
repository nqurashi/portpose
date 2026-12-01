# Acceptance evidence (A1 to A13)

Release candidate: `v1.0.0`. Passing tests verify the implemented behaviour. They do not mean any authority will accept a photo.

## Environment

- **Commit:** the `v1.0.0` tag. `version.json` on the live site shows the deployed commit.
- **Automated runs:**
  - Google Chrome 157.0.8103.38 through Playwright 1.65.1, as two projects: Desktop Chrome and Pixel 7 (mobile Chrome emulation).
  - Node 24 locally, Node 22 in CI.
- **Server rehearsal:**
  - Caddy 2.11.9, the version the official apt repository installs, run in Docker with `deploy/Caddyfile` and `deploy/server/portpose-release`.
  - The server bootstrap script was run in an Ubuntu 24.04 container, with systemd and sshd stubbed and an Oracle-style iptables chain.
- **Fixtures:** synthetic images only (`tests/fixtures/`, made by `scripts/make-fixtures.mjs`). No real portraits are in Git.
- **Face and background spot check:** public-domain NASA portraits kept outside the repository during M2.

## Gates (every commit)

| Gate | Result |
|---|---|
| `pnpm lint` | pass |
| `pnpm typecheck` | pass |
| `pnpm test` | 57 unit tests pass |
| `pnpm build` | pass (static export, `version.json` written) |
| `pnpm e2e` | 67 pass and 7 skipped by design (desktop-only or phone-only tests, plus the evidence recorder), on Desktop and mobile Chrome |
| `pnpm audit` (all dependencies) | no known vulnerabilities |

## Results

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| A1 | All three modes work through download | **Pass** | `e2e/tool.spec.ts` covers visa, passport and custom. `e2e/m2.spec.ts` covers custom with a white background. Recorded outputs are in [outputs.json](outputs.json). |
| A2 | Final JPEGs meet the active specifications | **Pass** | Each download is decoded independently with jpeg-js and checked by `verifyOutput` (see [outputs.json](outputs.json)). Unit tests in `tests/unit/export.test.ts` and `jpeg.test.ts`. |
| A3 | The person remains proportionate and recognizable | **Partial** | Only uniform scaling and limited rotation are possible, and no appearance edits (`geometry.test.ts`). Spot-checked on public-domain portraits. **Needs** the owner's consented or licensed photo set. |
| A4 | Model failures preserve manual preparation | **Pass** | `m2.spec.ts` "model failure keeps the full manual workflow". `a11y.spec.ts` axe check runs with the models blocked. |
| A5 | Unusual input has a useful outcome | **Pass** (HEIC on real devices pending) | `tool.spec.ts` covers SVG, corrupt, tiny, transparent PNG, flat image and EXIF orientation 6. `m2.spec.ts` covers no person for segmentation. Oversized-input limits are unit tested. HEIC decodes only where the browser supports it natively; this needs a real iPhone (A7). |
| A6 | Photo and derived data stay local | **Pass** | `site.spec.ts` and `tool.spec.ts`: no external requests, and localStorage, sessionStorage, IndexedDB and the Cache API stay empty. CSP `connect-src 'self'` is checked live by `deploy/check-live.sh`. The MediaPipe telemetry is blocked by a network guard and was verified for 70 s with both models loaded (M2). |
| A7 | Real mobile downloads work | **Pending: owner tester** | Automated on emulated Pixel 7 only. Needs iPhone Safari, Android Chrome and desktop Edge: record versions, save behaviour and model timings. |
| A8 | Controls and findings are accessible | **Pass** (screen-reader pass on devices pending) | `a11y.spec.ts` runs WCAG 2.2 AA axe on every tool state and step. It also covers a keyboard-only flow with download, visible focus, touch targets (at least 44 px for buttons, 24 px for other controls), text labels on every status, and 200 % text at 640 px. `site.spec.ts` runs axe on every page and checks the 320 px layout. A manual VoiceOver and TalkBack pass belongs with A7. |
| A9 | Free use and referral boundaries hold | **Pass** | No gate, watermark or account. Downloads are not blocked by the checklist (`m2.spec.ts`). Fixed UTM values on the hero and result links (`site.spec.ts`, `m2.spec.ts`, `referral.test.ts`). No photo data appears in any link. |
| A10 | Hosting and recovery work | **Rehearsed locally; live blocked: Oracle and DNS access** | [a10-rehearsal.log](a10-rehearsal.log) records each step below. HTTPS, the redirects and the certificate checks run with `deploy/check-live.sh https://portpose.com` once DNS points at the VM. |
| A11 | Ownership and costs are documented | **Pass** (Oracle eligibility to be confirmed by the owner) | Source lives in the owner's repository `nqurashi/portpose`, and a clean build runs from the lockfile. Model checksums and licences are in `LICENSES/MODELS.md`. Dependency notices are in `LICENSES/THIRD_PARTY.md`. Costs, the Oracle resource estimate and CI limits are in `docs/DEPLOYMENT.md` section 10. |
| A12 | Background editing and profile changes are safe | **Pass** (edge quality review pending A3 photos) | `m2.spec.ts` covers a custom copy from a U.S. format, replace, compare, restore, cancel or failure, and returning to U.S. with the original background and a new review. A unit-level policy guard blocks any edited background under a U.S. profile. |
| A13 | The required hero banner works | **Pass** (copy pending owner approval) | `site.spec.ts` checks the labelled advertisement, the fixed UTM link, a new tab, an unobstructed Create Photo button, the 320 px layout and axe. |

The A10 rehearsal log covers:
1. Release verification against `MANIFEST.sha256`.
2. Live checks: all routes, the 404 page, every header and cache rule, the models and the deployed commit.
3. A release switch with an editor tab open. The old tab still loaded face guidance, replaced the background and downloaded.
4. A container restart.
5. A rollback, then a rollback to a named release.

## Performance

Measured with `scripts/measure-perf.mjs`: Pixel 7 emulation, 4x CPU slowdown, 1.6 Mbps and 150 ms round trip, served by Caddy with compression.

| Route | FCP | LCP | CLS | Transferred | JS |
|---|---|---|---|---|---|
| `/` | 0.88 s | 0.88 s | 0 | 317 kB | 214 kB |
| `/create/` | 0.74 s | 2.24 s | 0 | 291 kB | 214 kB |
| `/photo-sizes/` | 0.82 s | 0.82 s | 0 | 305 kB | 214 kB |
| `/photo-tips/` | 0.78 s | 0.78 s | 0 | 232 kB | 153 kB |
| `/faq/` | 0.78 s | 0.78 s | 0 | 233 kB | 153 kB |

`/create/` reaches LCP once the tool renders in the browser, because it reads `?format=`. The page reserves its height, so nothing shifts.

The owner's Lighthouse run against the uncompressed local preview server scored 100 for accessibility and 100 for SEO. Its two console errors came from a preview server left running across a rebuild, which served stale CSP hashes. That is fixed in `scripts/serve.mjs`, and `site.spec.ts` now fails on any console error or CSP violation. Production packages `headers.caddy` with each build.

## Release blockers check

| Blocker (v3 section 11) | State |
|---|---|
| Unresolved technical output failures | None known |
| Photo-data transmission | None. Automated tests and the CSP enforce it |
| Prohibited app persistence | None. Automated storage checks |
| Broken mobile downloads | None on emulation. Real devices pending (A7) |
| Missing owner-requested features | None in the v3 scope |
| Edited background exported under a U.S. profile | Impossible. Policy guard plus e2e |

## Recorded limitations

- **Real devices:** iPhone and Android testing, HEIC, and screen readers on devices need the owner's tester (A7).
- **Background edges:** edge quality on hair, head coverings and a range of skin tones needs consented photos (A3, A12).
- **Live hosting:** live HTTPS, DNS, certificate renewal and a real VM reboot need Oracle and DNS access (A10).
- **Placeholders:** operator details and the banner wording are placeholders pending owner approval.
