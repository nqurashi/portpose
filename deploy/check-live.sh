#!/usr/bin/env bash
# Live checks after a deploy or rollback (A10): HTTPS, redirects, direct routes, 404,
# security headers, cache rules, models and the deployed commit.
#
#   deploy/check-live.sh https://portpose.com [expected-commit]
#   deploy/check-live.sh http://localhost:8080 [expected-commit]   (rehearsal: skips HTTPS checks)
# pass() always succeeds, so "test && pass || bad" is safe here.
# shellcheck disable=SC2015
set -uo pipefail

url="${1:?usage: deploy/check-live.sh <site-url> [expected-commit]}"
url="${url%/}"
expected="${2:-}"
fail=0
pass() { printf 'ok    %s\n' "$1"; }
bad() { printf 'FAIL  %s\n' "$1"; fail=1; }
# Every request has a time limit and retries, so a flaky network fails a check instead of hanging.
curl() { command curl --connect-timeout 10 --max-time 30 --retry 3 --retry-all-errors --retry-delay 2 "$@"; }

status() { curl -s -o /dev/null -w '%{http_code}' "$1"; }
header() { curl -s -D - -o /dev/null "$1" | tr -d '\r' | grep -i "^$2:" | head -1 | cut -d' ' -f2-; }

for path in / /create/ /photo-sizes/ /photo-tips/ /faq/ /about/ /privacy/ /terms/ /sitemap.xml /robots.txt /version.json; do
	code="$(status "$url$path")"
	[ "$code" = 200 ] && pass "GET $path 200" || bad "GET $path returned $code"
done

code="$(status "$url/create/?format=us-visa")"
[ "$code" = 200 ] && pass "direct route with query 200" || bad "direct route with query returned $code"

body="$(curl -s -w '\n%{http_code}' "$url/no-such-page/")"
[ "${body##*$'\n'}" = 404 ] && pass "unknown route 404" || bad "unknown route returned ${body##*$'\n'}"
grep -q 'Page not found' <<<"$body" && pass "404 page content" || bad "404 page content missing"

csp="$(header "$url/" content-security-policy)"
grep -q "connect-src 'self'" <<<"$csp" && pass "CSP connect-src 'self'" || bad "CSP missing connect-src 'self'"
grep -q "frame-ancestors 'none'" <<<"$csp" && pass "CSP frame-ancestors 'none'" || bad "CSP frame-ancestors missing"
[ "$(header "$url/" x-content-type-options)" = nosniff ] && pass "nosniff" || bad "nosniff missing"
[ -n "$(header "$url/" referrer-policy)" ] && pass "Referrer-Policy" || bad "Referrer-Policy missing"
[ -n "$(header "$url/" permissions-policy)" ] && pass "Permissions-Policy" || bad "Permissions-Policy missing"
[ -n "$(header "$url/no-such-page/" content-security-policy)" ] && pass "CSP on 404" || bad "CSP missing on 404"
[ -z "$(header "$url/" server)" ] && pass "Server header removed" || bad "Server header present"

grep -qi 'no-cache' <<<"$(header "$url/version.json" cache-control)" && pass "version.json no-cache" || bad "version.json cacheable"
grep -qi 'no-cache' <<<"$(header "$url/create/" cache-control)" && pass "HTML no-cache" || bad "HTML cacheable"
asset="$(curl -s "$url/" | grep -o '/_next/static/[^"]*\.js' | head -1)"
if [ -n "$asset" ]; then
	grep -qi immutable <<<"$(header "$url$asset" cache-control)" && pass "fingerprinted asset immutable" || bad "asset cache rule"
else
	bad "no fingerprinted asset found on /"
fi
for m in /mediapipe/models/face_landmarker-float16-v1.task /mediapipe/models/selfie_segmenter-float16-v1.tflite /mediapipe/wasm/vision_wasm_internal.wasm; do
	code="$(status "$url$m")"
	[ "$code" = 200 ] && pass "model asset $m" || bad "model asset $m returned $code"
done

# Photos-processed counter: a warning, not a failure, so the static site can be released before
# deploy/server/setup-counter.sh has run (the homepage then shows the starting figure).
counter="$(curl -s --retry 0 "$url/api/photos-processed")"
if grep -qE '^\{"count": ?[0-9]+\}$' <<<"$counter"; then
	pass "photos-processed counter $counter"
else
	printf 'WARN  photos-processed counter not answering (run deploy/server/setup-counter.sh on the server)\n'
fi
[ "$(status "$url/api/other")" = 404 ] && pass "other /api/ paths 404" || bad "other /api/ path not 404"

version="$(curl -s "$url/version.json")"
commit="$(node -e 'try{console.log(JSON.parse(process.argv[1]).commit??"")}catch{console.log("")}' "$version")"
if [ -n "$expected" ]; then
	[ "$commit" = "$expected" ] && pass "deployed commit $commit" || bad "deployed commit $commit, expected $expected"
else
	echo "info  deployed commit ${commit:-unknown}"
fi

case "$url" in
https://*)
	host="${url#https://}"
	grep -q 'max-age=' <<<"$(header "$url/" strict-transport-security)" && pass "HSTS" || bad "HSTS missing"
	loc="$(curl -s -o /dev/null -w '%{redirect_url}' "http://$host/photo-tips/")"
	[ "$loc" = "https://$host/photo-tips/" ] && pass "HTTP redirects to HTTPS" || bad "HTTP redirect went to '$loc'"
	loc="$(curl -s -o /dev/null -w '%{redirect_url}' "https://www.$host/faq/")"
	[ "$loc" = "https://$host/faq/" ] && pass "www redirects to apex" || bad "www redirect went to '$loc'"
	days="$(echo | timeout 30 openssl s_client -servername "$host" -connect "$host:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)"
	[ -n "$days" ] && pass "certificate valid until $days" || bad "could not read certificate"
	;;
*) echo "info  HTTP rehearsal: HTTPS, HSTS, www and certificate checks skipped" ;;
esac

[ "$fail" = 0 ] && echo "All live checks passed." || echo "Live checks FAILED."
exit "$fail"
