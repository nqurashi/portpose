#!/usr/bin/env bash
# Builds a verified, versioned release archive from a clean, tagged commit.
#
#   scripts/package-release.sh            requires HEAD to carry a tag (for example v1.0.0)
#   ALLOW_UNTAGGED=1 scripts/package-release.sh   rehearsal build named after the short commit
#   SKIP_E2E=1 ...                         skip Playwright (only for rehearsals; never for a real release)
#
# Output: dist/portpose-<tag>.tar.gz and dist/portpose-<tag>.tar.gz.sha256
# Archive contents: site/ (static export), headers.caddy, MANIFEST.sha256
set -euo pipefail
cd "$(dirname "$0")/.."

[ -z "$(git status --porcelain)" ] || { echo "Working tree is not clean; commit first." >&2; exit 1; }

tag="$(git describe --tags --exact-match HEAD 2>/dev/null || true)"
release_tag="$tag"
if [ -z "$tag" ]; then
	if [ "${ALLOW_UNTAGGED:-}" = "1" ]; then
		tag="dev-$(git rev-parse --short=12 HEAD)"
	else
		echo "HEAD has no tag. Tag the release (git tag -a vX.Y.Z) or set ALLOW_UNTAGGED=1 for a rehearsal." >&2
		exit 1
	fi
fi
name="portpose-$tag"

pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:release
RELEASE_TAG="$release_tag" pnpm build
if [ "${SKIP_E2E:-}" != "1" ]; then pnpm e2e; fi

stage="dist/$name"
rm -rf "$stage" "dist/$name.tar.gz" "dist/$name.tar.gz.sha256"
mkdir -p "$stage"
cp -a out "$stage/site"
node scripts/gen-caddy-headers.mjs "$stage/site" >"$stage/headers.caddy"
(cd "$stage" && find site headers.caddy -type f -print0 | sort -z | xargs -0 sha256sum >MANIFEST.sha256)
tar --owner=0 --group=0 --numeric-owner -C "$stage" -czf "dist/$name.tar.gz" .
(cd dist && sha256sum "$name.tar.gz" >"$name.tar.gz.sha256")
rm -rf "$stage"

echo "Release archive: dist/$name.tar.gz"
cat "dist/$name.tar.gz.sha256"
grep -E '"(version|tag|commit|dirty)"' out/version.json
