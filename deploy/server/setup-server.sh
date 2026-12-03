#!/usr/bin/env bash
# One-time bootstrap for a fresh Ubuntu 24.04 (aarch64 or x86_64) Oracle Always Free VM.
# Run as root from a checkout of the repository:  sudo deploy/server/setup-server.sh you@example.com
#
# Installs Caddy from its official apt repository, creates the `deploy` user and the
# /srv/portpose release layout, installs the release manager and the photos-processed counter, opens ports 80/443 in the
# host firewall and disables SSH password login. It does not touch Oracle networking
# (security list rules are set in the Oracle console, see docs/DEPLOYMENT.md).
set -euo pipefail

acme_email="${1:?usage: setup-server.sh <certificate-contact-email>}"
here="$(cd "$(dirname "$0")" && pwd)"
[ "$(id -u)" = 0 ] || { echo "Run as root." >&2; exit 1; }

echo "== packages"
export DEBIAN_FRONTEND=noninteractive
# Answer iptables-persistent's install questions up front (save current rules).
printf 'iptables-persistent iptables-persistent/autosave_v4 boolean true\niptables-persistent iptables-persistent/autosave_v6 boolean true\n' | debconf-set-selections
apt-get update
apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg unattended-upgrades netfilter-persistent iptables-persistent python3
if ! command -v caddy >/dev/null; then
	curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
	curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' >/etc/apt/sources.list.d/caddy-stable.list
	apt-get update
	apt-get install -y caddy
fi
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "== deploy user and release layout"
id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
install -d -m 0700 -o deploy -g deploy /home/deploy/.ssh
if [ -f /home/ubuntu/.ssh/authorized_keys ] && [ ! -s /home/deploy/.ssh/authorized_keys ]; then
	install -m 0600 -o deploy -g deploy /home/ubuntu/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
	echo "Copied the ubuntu user's authorized_keys to deploy. Replace them with the deploy key if different."
fi
install -d -m 0755 -o deploy -g deploy /srv/portpose /srv/portpose/releases /srv/portpose/incoming
install -m 0755 "$here/portpose-release" /usr/local/bin/portpose-release
install -m 0440 "$here/sudoers-portpose" /etc/sudoers.d/portpose
visudo -cf /etc/sudoers.d/portpose

echo "== photos-processed counter (loopback only, one number on disk)"
install -m 0755 "$here/portpose-counter" /usr/local/bin/portpose-counter
install -m 0644 "$here/portpose-counter.service" /etc/systemd/system/portpose-counter.service
systemctl daemon-reload
systemctl enable --now portpose-counter

echo "== caddy"
install -d /etc/systemd/system/caddy.service.d
install -m 0644 "$here/caddy-override.conf" /etc/systemd/system/caddy.service.d/portpose.conf
umask 077
printf 'PORTPOSE_ACME_EMAIL=%s\n' "$acme_email" >/etc/default/caddy
umask 022
install -m 0644 "$here/../Caddyfile" /etc/caddy/Caddyfile.portpose
systemctl daemon-reload
systemctl enable caddy
# Certificates and ACME account live in /var/lib/caddy (Caddy's persistent data directory).
ls -ld /var/lib/caddy

echo "== host firewall (Oracle Ubuntu images reject everything except SSH by default)"
for p in 80 443; do
	if ! iptables -C INPUT -p tcp -m state --state NEW --dport "$p" -j ACCEPT 2>/dev/null; then
		# Insert before the image's catch-all REJECT rule; append if there is none.
		reject_line="$(iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" { print $1; exit }')"
		if [ -n "$reject_line" ]; then
			iptables -I INPUT "$reject_line" -p tcp -m state --state NEW --dport "$p" -j ACCEPT
		else
			iptables -A INPUT -p tcp -m state --state NEW --dport "$p" -j ACCEPT
		fi
	fi
done
netfilter-persistent save

echo "== ssh: keys only"
# OpenSSH keeps the FIRST value it reads for each keyword, and Ubuntu includes
# sshd_config.d/*.conf in name order at the top of sshd_config. A 00- prefix therefore wins
# over images that enable passwords in 50-cloud-init.conf. Then the effective settings are
# checked, not just the syntax, and setup stops if the policy is not in force.
rm -f /etc/ssh/sshd_config.d/60-portpose.conf
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\n' >/etc/ssh/sshd_config.d/00-portpose.conf
grep -qE '^[[:space:]]*Include[[:space:]]+/etc/ssh/sshd_config\.d/\*\.conf' /etc/ssh/sshd_config ||
	{ echo "sshd_config does not include sshd_config.d/*.conf; set the policy there by hand." >&2; exit 1; }
sshd -t
for ctx in "" "user=root,host=example.invalid,addr=192.0.2.1" "user=deploy,host=example.invalid,addr=192.0.2.1" "user=ubuntu,host=example.invalid,addr=192.0.2.1"; do
	effective="$(if [ -n "$ctx" ]; then sshd -T -C "$ctx"; else sshd -T; fi)"
	for want in "passwordauthentication no" "kbdinteractiveauthentication no" "permitrootlogin no"; do
		grep -qx "$want" <<<"$effective" ||
			{ echo "SSH policy not effective (${ctx:-default}): expected '$want'. Check sshd_config and its Match blocks." >&2; exit 1; }
	done
done
systemctl reload ssh
echo "ssh: password, keyboard-interactive and root login are off (effective settings checked)"

cat <<'NEXT'

Server prepared. Next (from your own machine, see docs/DEPLOYMENT.md):
  1. PORTPOSE_SSH=deploy@<server-ip> PORTPOSE_URL=http://<server-ip> deploy/deploy.sh dist/portpose-<tag>.tar.gz
     (the default Caddyfile is still active, so live checks may fail until step 2)
  2. On the server: sudo cp /etc/caddy/Caddyfile.portpose /etc/caddy/Caddyfile && sudo systemctl reload caddy
  3. Point DNS at the server, then: deploy/check-live.sh https://portpose.com
NEXT
