#!/usr/bin/env bash
# Regression tests for deploy/server/portpose-counter on a free loopback port with a temporary state file.
#   bash tests/counter/counter.test.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
work="$(mktemp -d)"
port="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')"
url="http://127.0.0.1:$port/api/photos-processed"
pid=""
cleanup() { [ -n "$pid" ] && kill "$pid" 2>/dev/null; rm -rf -- "$work"; }
trap cleanup EXIT
pass=0
ok() { echo "ok    $*"; pass=$((pass + 1)); }
fail() { echo "FAIL  $*" >&2; exit 1; }

start() {
	PORTPOSE_COUNTER_STATE="$work/count" PORTPOSE_COUNTER_PORT="$port" PORTPOSE_COUNTER_PER_IP="${1:-30}" \
		PORTPOSE_COUNTER_GLOBAL="${2:-2000}" python3 -I deploy/server/portpose-counter >"$work/out.log" 2>&1 &
	pid=$!
	for _ in $(seq 1 50); do curl -fs "$url" >/dev/null 2>&1 && return 0; sleep 0.1; done
	fail "server did not start: $(cat "$work/out.log")"
}
stop() { kill "$pid"; wait "$pid" 2>/dev/null || true; pid=""; }
code() { curl -s -o "$work/body" -w '%{http_code}' "$@"; }
post() { code -X POST -H 'X-PortPose-Event: download' "$@" "$url"; }

start 3 2000
[ "$(curl -fs "$url")" = '{"count": 0}' ] && ok "starts at 0 with no state file" || fail "initial count"
[ "$(post)" = 200 ] && grep -q '"count": 1' "$work/body" && ok "POST adds one" || fail "POST"
[ "$(code -X POST "$url")" = 400 ] && ok "POST without the event header is refused" || fail "missing header"
[ "$(code -X POST -H 'X-PortPose-Event: download' --data 'photo' "$url")" = 413 ] && ok "POST with a body is refused" || fail "body"
[ "$(code -X OPTIONS -H 'Origin: https://evil.example' "$url")" = 405 ] && ! grep -qi 'access-control' <(curl -si -X OPTIONS "$url") && ok "no CORS preflight approval" || fail "preflight"
[ "$(code "http://127.0.0.1:$port/other")" = 404 ] && ok "other paths 404" || fail "other path"
[ "$(code -X DELETE "$url")" = 405 ] && ok "DELETE not allowed" || fail "delete"
curl -si "$url" | grep -qi '^cache-control: no-store' && ok "no-store" || fail "cache header"
post >/dev/null; post >/dev/null
[ "$(post)" = 429 ] && grep -q '"count": 3' "$work/body" && ok "per-client limit (3) holds the count" || fail "per-ip limit"
[ "$(post -H 'X-Forwarded-For: 198.51.100.7')" = 200 ] && ok "another client may still count" || fail "other client"
[ "$(cat "$work/count")" = 4 ] && ok "state file holds only the number" || fail "state file: $(cat "$work/count")"
[ ! -s "$work/out.log" ] || ! grep -q 'POST\|GET' "$work/out.log" && ok "no request logs" || fail "request logged"
stop

start 30 2000
[ "$(curl -fs "$url")" = '{"count": 4}' ] && ok "count survives restart" || fail "persist"
stop
echo "garbage" >"$work/count"
start 30 1
[ "$(curl -fs "$url")" = '{"count": 0}' ] && ok "corrupt state reads as 0" || fail "corrupt"
post >/dev/null
[ "$(post -H 'X-Forwarded-For: 203.0.113.9')" = 429 ] && ok "global limit holds" || fail "global"
stop
echo "$pass counter checks passed"
