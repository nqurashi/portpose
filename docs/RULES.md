# Rules

## Product (owner spec, non-negotiable)
- Photo bytes, previews, masks and face data never leave the device or enter storage, logs or analytics.
- No account, payment, watermark, email or required ad click.
- Only orient, crop, proportional scale, small rotate (<= 10 deg), encode. White background only in Custom, labelled.
- Never export an edited background under a U.S. profile. Switching back to U.S. restores the original.
- Never show "approved", "guaranteed", "compliant" or scores. Estimates are labelled as estimates.
- Profiles are the single source of truth; bump `version` on any rule change and update `verifiedOn`.
- No paid service, model or licence with obligations without owner approval.

## Development
- Small feature branches and PRs into `main`; keep `main` releasable; never force-push `main`.
- Before every PR: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e`.
- Tests validate independently decoded output, not just implementation logic.
- No secrets, keys, tokens or private portraits in Git. Test fixtures are synthetic.
- Every deployment maps to a tagged commit, packaged by `scripts/package-release.sh` (refuses untagged or dirty trees).
- Keep the CSP strict: no `unsafe-eval`, no inline scripts without hashes, `connect-src 'self'`. Any console error or
  CSP violation fails `e2e/site.spec.ts`.
- Accessibility: WCAG 2.2 AA (axe on every tool state), 44 px buttons, 24 px other targets, text on every status.
- Run `node scripts/gen-notices.mjs` after any dependency change and commit `LICENSES/THIRD_PARTY.md`.
