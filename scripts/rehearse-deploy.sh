#!/usr/bin/env bash
# Local deployment rehearsal (A10) using the production Caddyfile and release manager
# in Docker (pinned caddy image). Exercises: activate, live checks, a release switch with
# an editor tab open, restart persistence, rollback and status.
#
#   scripts/rehearse-deploy.sh dist/portpose-<tag>.tar.gz
set -euo pipefail
cd "$(dirname "$0")/.."

tarball="$(realpath "${1:?usage: scripts/rehearse-deploy.sh dist/portpose-<tag>.tar.gz}")"
image="caddy:2.11.9-alpine"
container="portpose-rehearsal"
port="${REHEARSAL_PORT:-8080}"
url="http://localhost:$port"
work="$(realpath dist)/rehearsal"
base="$work/srv"

docker rm -f "$container" >/dev/null 2>&1 || true
rm -rf "$work"
mkdir -p "$base/incoming"

export PORTPOSE_BASE="$base"
export PORTPOSE_RELOAD_CMD="true"
release=deploy/server/portpose-release

echo "== 1. activate first release"
$release activate "$tarball"
docker run -d --name "$container" -p "$port:8080" \
	-e PORTPOSE_SITE="http://:8080" -e PORTPOSE_WWW="http://www.localhost:8081" \
	-e PORTPOSE_BASE=/srv/portpose -e PORTPOSE_ACME_EMAIL=rehearsal@example.invalid \
	-v "$base:/srv/portpose:ro" -v "$PWD/deploy/Caddyfile:/etc/caddy/Caddyfile:ro" "$image" >/dev/null
export PORTPOSE_RELOAD_CMD="docker exec $container caddy reload --config /etc/caddy/Caddyfile --force"
for _ in $(seq 30); do curl -sf -o /dev/null "$url/" && break; sleep 0.5; done
docker exec "$container" caddy version
expected="$(tar -xzOf "$tarball" ./site/version.json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).commit??""))')"
deploy/check-live.sh "$url" "$expected"

echo "== 2. second release (simulated new build: none of the first build's chunk files)"
b="$work/b"
mkdir -p "$b"
tar -xzf "$tarball" -C "$b"
rm -rf "$b/site/_next/static"
(cd "$b" && find site headers.caddy -type f -print0 | sort -z | xargs -0 sha256sum >MANIFEST.sha256)
tar -C "$b" -czf "$base/incoming/portpose-rehearsal-b.tar.gz" .
node scripts/rehearsal-tab.mjs "$url" "$release activate $base/incoming/portpose-rehearsal-b.tar.gz"
echo "carried assets: $(wc -l <"$base/current/CARRIED.txt")"
deploy/check-live.sh "$url" "$expected"

echo "== 3. restart persistence"
docker restart "$container" >/dev/null
for _ in $(seq 30); do curl -sf -o /dev/null "$url/" && break; sleep 0.5; done
deploy/check-live.sh "$url" "$expected"

echo "== 4. rollback"
$release rollback
$release status
deploy/check-live.sh "$url" "$expected"

echo "== 5. rollback to a named release"
$release rollback portpose-rehearsal-b
deploy/check-live.sh "$url" "$expected" >/dev/null && echo "ok    named rollback serves the site"
cat "$base/history.log"

docker rm -f "$container" >/dev/null
echo "Rehearsal passed."
