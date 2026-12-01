#!/usr/bin/env bash
# One-command rollback to the previous release (or a named one), then live checks.
#
#   PORTPOSE_SSH=deploy@<server-ip> deploy/rollback.sh            previous release
#   PORTPOSE_SSH=deploy@<server-ip> deploy/rollback.sh portpose-v1.0.0
set -euo pipefail
cd "$(dirname "$0")/.."

ssh_target="${PORTPOSE_SSH:?set PORTPOSE_SSH=user@host}"
site_url="${PORTPOSE_URL:-https://portpose.com}"
target="${1:-}"
if [ -n "$target" ] && ! [[ "$target" =~ ^portpose-[A-Za-z0-9._-]+$ ]]; then
	echo "Unexpected release name: $target" >&2
	exit 1
fi

# shellcheck disable=SC2029  # values are expanded locally on purpose
ssh "$ssh_target" "portpose-release rollback $target && portpose-release status"
deploy/check-live.sh "$site_url"
