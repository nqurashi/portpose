#!/usr/bin/env bash
# Regression tests for deploy/server/portpose-release in a temporary directory.
# Reloads are stubbed; nothing outside the sandbox is touched.
#
#   bash tests/release/release-manager.test.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
release="$PWD/deploy/server/portpose-release"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
export PORTPOSE_BASE="$work/srv"
export PORTPOSE_RELOAD_CMD="true"
pass=0

ok() { echo "ok    $*"; pass=$((pass + 1)); }
fail() { echo "FAIL  $*" >&2; exit 1; }
cur() { basename "$(readlink "$PORTPOSE_BASE/current")"; }

# make_release <name> <chunk> [hook]: a minimal valid release; hook runs in the staging dir
# after the manifest is written (to add unlisted or unsafe content).
make_release() {
	local name="$1" chunk="$2" hook="${3:-}" d="$work/build/$1"
	rm -rf "$d"
	mkdir -p "$d/site/_next/static/chunks"
	echo "<h1>$name</h1>" >"$d/site/index.html"
	echo "404" >"$d/site/404.html"
	echo "{\"version\":\"$name\"}" >"$d/site/version.json"
	echo "chunk $chunk" >"$d/site/_next/static/chunks/$chunk.js"
	printf '# Generated\nheader {\n\tX-Test "%s"\n\t-Server\n}\n' "$name" >"$d/headers.caddy"
	(cd "$d" && find site headers.caddy -type f -print0 | sort -z | xargs -0 sha256sum >MANIFEST.sha256)
	if [ -n "$hook" ]; then (cd "$d" && eval "$hook"); fi
	tar -C "$d" -czf "$work/$name.tar.gz" .
	echo "$work/$name.tar.gz"
}

expect_reject() {
	local label="$1" tarball="$2" msg="$3" out
	if out="$("$release" activate "$tarball" 2>&1)"; then fail "$label: activated"; fi
	grep -q "$msg" <<<"$out" || fail "$label: unexpected message: $out"
	[ ! -e "$PORTPOSE_BASE/releases/$(basename "$tarball" .tar.gz)" ] || fail "$label: release dir left behind"
	ok "$label rejected"
}

mkdir -p "$work/outside" && echo "OUTSIDE" >"$work/outside/marker.txt"

# OPS-03: a failed first activation leaves no active pointer.
a="$(make_release portpose-a chunkA)"
if PORTPOSE_RELOAD_CMD=false "$release" activate "$a" >/dev/null 2>&1; then fail "first activation with failing reload succeeded"; fi
[ ! -e "$PORTPOSE_BASE/current" ] && [ ! -L "$PORTPOSE_BASE/current" ] || fail "current left behind after failed first activation"
ok "failed first activation leaves no current pointer"
rm -rf "$PORTPOSE_BASE"

"$release" activate "$a" >/dev/null
[ "$(cur)" = portpose-a ] || fail "first activation"
ok "valid release activates"

# SEC-03: symlinks (one and many), hard links, FIFOs, unlisted files, unsafe paths.
expect_reject "one symlink" "$(make_release portpose-s1 c 'ln -s ../outside/marker.txt site/link.txt')" "only regular files"
expect_reject "1500 symlinks" "$(make_release portpose-s2 c 'for i in $(seq 1500); do ln -s "'"$work"'/outside/marker.txt" "site/link-$i-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.txt"; done')" "only regular files"
expect_reject "hard link" "$(make_release portpose-h c 'ln site/404.html site/hard.html')" "only regular files"
expect_reject "fifo" "$(make_release portpose-f c 'mkfifo site/pipe')" "only regular files"
expect_reject "unlisted file" "$(make_release portpose-u c 'echo extra >site/extra.html')" "list exactly"
expect_reject "listed but missing file" "$(make_release portpose-m c 'rm site/_next/static/chunks/c.js')" "list exactly"
expect_reject "checksum mismatch" "$(make_release portpose-x c 'echo changed >site/404.html')" "checksum mismatch"
expect_reject "malformed manifest" "$(make_release portpose-y c 'echo "nonsense" >>MANIFEST.sha256')" "malformed"
expect_reject "extra Caddy directive" "$(make_release portpose-cd c 'printf "root * /\n" >>headers.caddy && (find site headers.caddy -type f -print0 | sort -z | xargs -0 sha256sum >MANIFEST.sha256)')" "generated header block"
expect_reject "Caddy placeholder" "$(make_release portpose-cp c 'printf "header {\n\tX-Leak \"{env.PORTPOSE_ACME_EMAIL}\"\n}\n" >headers.caddy && (find site headers.caddy -type f -print0 | sort -z | xargs -0 sha256sum >MANIFEST.sha256)')" "generated header block"
python3 -I - "$work/portpose-dots.tar.gz" <<'PY'
import io, sys, tarfile
with tarfile.open(sys.argv[1], "w:gz") as t:
    for name in ["./site/index.html", "./site/../../escape.txt"]:
        data = b"x"
        info = tarfile.TarInfo(name); info.size = len(data)
        t.addfile(info, io.BytesIO(data))
PY
expect_reject "dot-dot path" "$work/portpose-dots.tar.gz" "unsafe path"
[ ! -e "$work/escape.txt" ] && [ ! -e "$PORTPOSE_BASE/escape.txt" ] || fail "dot-dot entry was extracted"
[ "$(cur)" = portpose-a ] || fail "a rejected release changed current"
ok "rejections leave the active release unchanged"

# OPS-02: forward and rollback both carry the outgoing release's own chunks.
"$release" activate "$(make_release portpose-b chunkB)" >/dev/null
[ -f "$PORTPOSE_BASE/current/site/_next/static/chunks/chunkA.js" ] || fail "A chunk not carried into B"
"$release" rollback >/dev/null
[ "$(cur)" = portpose-a ] || fail "rollback target"
[ -f "$PORTPOSE_BASE/current/site/_next/static/chunks/chunkB.js" ] || fail "B chunk not carried on rollback"
ok "rollback keeps the newer release's chunks available"
"$release" rollback portpose-b >/dev/null
if "$release" rollback '../../outside' >/dev/null 2>&1; then fail "rollback accepted an unsafe name"; fi
ok "rollback rejects unsafe release names"

# OPS-01: an activation that fails its reload late cannot undo a later successful one.
slow="$work/slow-reload.sh"
printf '#!/usr/bin/env bash\nsleep 2\nexit 1\n' >"$slow" && chmod +x "$slow"
c="$(make_release portpose-c chunkC)"
d="$(make_release portpose-d chunkD)"
PORTPOSE_RELOAD_CMD="$slow" "$release" activate "$c" >/dev/null 2>&1 &
pid=$!
sleep 0.5
"$release" activate "$d" >/dev/null
wait "$pid" && fail "slow failing activation reported success"
[ "$(cur)" = portpose-d ] || fail "later successful deploy was undone (current=$(cur))"
tail -n 1 "$PORTPOSE_BASE/history.log" | grep -q "activate portpose-d" || fail "history out of order"
ok "overlapping deploys are serialized; later success stays live"

[ -z "$(find "$PORTPOSE_BASE/releases" -maxdepth 1 -name '.tmp-*')" ] || fail "staging directories left behind"
ok "no staging directories left behind"
echo "release manager: $pass checks passed"
