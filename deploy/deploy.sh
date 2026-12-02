#!/usr/bin/env bash
# Uploads a packaged release to the server, activates it and runs the live checks.
#
#   PORTPOSE_SSH=deploy@<server-ip> deploy/deploy.sh dist/portpose-v1.0.0.tar.gz
#
# The SSH key and host stay on the administrator's machine (never in Git).
set -euo pipefail
cd "$(dirname "$0")/.."

tarball="${1:?usage: PORTPOSE_SSH=user@host deploy/deploy.sh dist/portpose-<tag>.tar.gz}"
ssh_target="${PORTPOSE_SSH:?set PORTPOSE_SSH=user@host}"
site_url="${PORTPOSE_URL:-https://portpose.com}"
base="${PORTPOSE_BASE:-/srv/portpose}"
name="$(basename "$tarball")"

[ -f "$tarball" ] || { echo "No such file: $tarball" >&2; exit 1; }
if [ -f "$tarball.sha256" ]; then (cd "$(dirname "$tarball")" && sha256sum --quiet -c "$name.sha256"); fi

echo "Uploading $name to $ssh_target"
scp -q "$tarball" "$ssh_target:$base/incoming/$name"
# shellcheck disable=SC2029  # values are expanded locally on purpose
ssh "$ssh_target" "portpose-release activate '$base/incoming/$name' && rm -f '$base/incoming/$name'"

expected_commit="$(tar -xzOf "$tarball" ./site/version.json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).commit??""))')"
deploy/check-live.sh "$site_url" "$expected_commit"
