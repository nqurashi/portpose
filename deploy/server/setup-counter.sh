#!/usr/bin/env bash
# Installs or updates the photos-processed counter and the Caddyfile that proxies it.
# Run as root on the server from a checkout of the repository (safe to run again):
#   sudo deploy/server/setup-counter.sh
#
# Copy the deploy folder fresh first, or scp nests it inside an existing copy:
#   ssh <host> 'rm -rf ~/portpose-deploy' && scp -r deploy <host>:~/portpose-deploy
#
# 1. Installs /usr/local/bin/portpose-counter and portpose-counter.service, starts it and checks it
#    answers on 127.0.0.1:8787.
# 2. Validates deploy/Caddyfile, installs it as /etc/caddy/Caddyfile (the old one is kept as
#    Caddyfile.before-counter) and reloads Caddy. If validation or reload fails, the old file stays.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
[ "$(id -u)" = 0 ] || { echo "Run as root." >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is missing: apt-get install -y python3" >&2; exit 1; }

echo "== counter service"
install -m 0755 "$here/portpose-counter" /usr/local/bin/portpose-counter
install -m 0644 "$here/portpose-counter.service" /etc/systemd/system/portpose-counter.service
systemctl daemon-reload
systemctl enable portpose-counter
systemctl restart portpose-counter
for _ in 1 2 3 4 5 6 7 8 9 10; do
	if curl -fsS --max-time 2 http://127.0.0.1:8787/api/photos-processed; then echo; break; fi
	sleep 1
done
curl -fsS --max-time 2 http://127.0.0.1:8787/api/photos-processed >/dev/null ||
	{ echo "counter did not start: journalctl -u portpose-counter" >&2; exit 1; }

echo "== caddy"
set -a
# shellcheck disable=SC1091
[ -f /etc/default/caddy ] && . /etc/default/caddy
set +a
install -m 0644 "$here/../Caddyfile" /etc/caddy/Caddyfile.portpose
# No certificate contact set (/etc/default/caddy empty): drop the email option, as on the live
# server. Caddy still obtains and renews certificates without it.
if [ -z "${PORTPOSE_ACME_EMAIL:-}" ]; then
	sed -i '/^[[:space:]]*email {\$PORTPOSE_ACME_EMAIL}[[:space:]]*$/d' /etc/caddy/Caddyfile.portpose
	echo "No PORTPOSE_ACME_EMAIL set: certificate contact email left out of the Caddyfile."
fi
caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile.portpose
[ -f /etc/caddy/Caddyfile ] && cp -p /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-counter
cp /etc/caddy/Caddyfile.portpose /etc/caddy/Caddyfile
if ! systemctl reload caddy; then
	echo "Caddy reload failed; restoring the previous Caddyfile" >&2
	[ -f /etc/caddy/Caddyfile.before-counter ] && cp -p /etc/caddy/Caddyfile.before-counter /etc/caddy/Caddyfile
	systemctl reload caddy || true
	exit 1
fi
echo "Done. Check from your machine: curl -s https://portpose.com/api/photos-processed"
