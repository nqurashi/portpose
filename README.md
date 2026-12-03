# PortPose

Free website for preparing U.S. passport and visa photo files on phones and computers (https://portpose.com).
Users choose a format, select a photo, adjust framing, review checks and download a JPEG.
All photo processing happens in the browser. There is no upload server, database or account. The only
server-side piece is a tiny photos-processed counter (one number, no photo data) shown on the homepage.

## Quick start

Requirements: Node 22+ and pnpm 12 (`corepack enable`).

```bash
pnpm i --frozen-lockfile
pnpm dev          # http://localhost:3000
pnpm lint         # ESLint
pnpm typecheck    # TypeScript strict
pnpm test         # Vitest unit tests (profiles, JPEG bytes, geometry, export, state)
pnpm build        # static export to out/
pnpm e2e          # Playwright against out/ (run pnpm build first)
node scripts/serve.mjs out   # preview the static build with production-like headers (127.0.0.1 only; HOST=0.0.0.0 to share on a LAN)
```

Locally you can run e2e with the system Chrome: `PW_CHANNEL=chrome pnpm e2e`.
MediaPipe WASM is copied into `public/mediapipe/wasm/` automatically before `dev` and `build` (models are committed in `public/mediapipe/models/`, see `LICENSES/MODELS.md`).
Release: tag the commit, then `scripts/package-release.sh` builds a verified archive and `deploy/deploy.sh` ships it (see docs/DEPLOYMENT.md).
Regenerate synthetic test fixtures with `node scripts/make-fixtures.mjs` (never commit real portraits).

## Layout

```
profiles/            versioned format rule records (single source for UI, checks, export)
src/app/             pages (static export)
src/components/      ui/, home/, tool/ (stepper, editor, review, reducer)
src/lib/profiles/    Zod schema and loader (build fails on an invalid profile)
src/lib/photo/       input checks, JPEG byte tools, geometry, encoder search, export, verifier, browser canvas ops
scripts/             static server, security headers, fixtures, screenshots
tests/unit/          Vitest; tests/fixtures/ synthetic images
e2e/                 Playwright end-to-end tests
deploy/              Caddyfile, deploy.sh, rollback.sh, check-live.sh, server/ (bootstrap, release manager)
docs/                PRD, ARCHITECTURE, RULES, DESIGN, TASKS, MEMORY, DEPLOYMENT, acceptance/
LICENSES/            model, font and third-party notices
```

## Documentation

- [docs/PRD.md](docs/PRD.md): scope, formats, acceptance checks
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): static architecture, local processing, privacy, models, costs
- [docs/RULES.md](docs/RULES.md): product and development rules
- [docs/DESIGN.md](docs/DESIGN.md): UI conventions and tokens
- [docs/TASKS.md](docs/TASKS.md): tracked tasks and open owner items
- [docs/MEMORY.md](docs/MEMORY.md): decisions and handoff state
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Oracle VM, DNS, Caddy, release, rollback, recovery, costs
- [docs/acceptance/](docs/acceptance/README.md): A1 to A13 evidence for the release
- [docs/RELEASES.md](docs/RELEASES.md): release history

PortPose is an independent service, not affiliated with the U.S. Department of State.
