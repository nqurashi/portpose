# Deployment, rollback and recovery

PortPose is a static site served by Caddy on one Oracle Cloud Always Free VM. There is no application server, database or upload endpoint, so a deployment is just a set of files, and recovery never involves customer data (PortPose stores no photos).

Credentials are never in this repository. The owner keeps the Oracle login, SSH private keys, DNS login and the certificate contact address in owner-approved storage.

## Files

| Path | Purpose |
|---|---|
| `deploy/Caddyfile` | Production Caddy config: canonical `https://portpose.com`, `www` and HTTP redirects, cache rules, 404 page. |
| `scripts/headers.mjs` | Single source of the security headers (CSP with build-specific script hashes, HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP, CORP, X-Frame-Options). |
| `scripts/gen-caddy-headers.mjs` | Turns those headers into `headers.caddy` for one build (packaged with every release). |
| `scripts/write-version.mjs` | Writes `version.json` (version, tag, commit, build time, profile versions) after every build. |
| `scripts/package-release.sh` | Clean tagged commit, then lint, typecheck, unit, build, e2e, then `dist/portpose-<tag>.tar.gz` with `MANIFEST.sha256`. |
| `deploy/server/setup-server.sh` | One-time VM bootstrap (Caddy apt repo, `deploy` user, `/srv/portpose`, firewall, SSH keys only). |
| `deploy/server/portpose-counter`, `portpose-counter.service` | Photos-processed counter (standard-library Python, 127.0.0.1:8787, one number in `/var/lib/portpose-counter/count`) and its sandboxed systemd unit. |
| `deploy/server/setup-counter.sh` | Installs or updates the counter and the Caddyfile on an existing server (validates, keeps the old Caddyfile, reloads). |
| `deploy/server/portpose-release` | On the server: verify, unpack, carry previous assets, switch, reload Caddy, roll back, status. |
| `deploy/deploy.sh` | From an admin machine: upload, activate, run live checks. |
| `deploy/rollback.sh` | One-command rollback (previous or named release), then live checks. |
| `deploy/check-live.sh` | Live checks for A10: HTTPS, redirects, direct routes, 404, headers, cache rules, models, deployed commit, certificate. |
| `scripts/rehearse-deploy.sh` | Local rehearsal of all of the above with the real Caddyfile in Docker. |

## 1. Oracle Always Free VM

1. In the owner's **home region**, check free capacity and the tenancy's remaining Always Free allowances (Governance, Limits, Quotas and Usage). Keep trial credits separate from Always Free eligibility.
2. Create a budget with an alert (Billing, Budgets). Oracle budget alerts warn; they are not hard spending caps. Do not upgrade the account or add paid resources without owner approval.
3. Create an instance:
   - Image: Canonical Ubuntu 24.04.
   - Shape: `VM.Standard.A1.Flex` (Ampere, Always Free eligible), **1 OCPU, 4 GB memory**. This is far more than a static site needs; it is not a traffic-capacity promise.
   - Boot volume: 50 GB (default). Stay inside the Always Free block-storage total.
   - Networking: a public subnet with a public IPv4 address. An ephemeral public IP is free but changes if the instance is recreated; check the current price of a reserved public IP before choosing one.
   - SSH: paste the administrator's **public** key only.
4. Virtual cloud network security list (or network security group): allow inbound TCP 80 and 443 from `0.0.0.0/0`. Allow TCP 22 only from the administrators' addresses. Nothing else.
5. If "Out of host capacity" appears, retry later or in another availability domain of the home region. If no free capacity exists, record the blocker; the release archive stays deployable anywhere Caddy runs.
6. Oracle may reclaim idle Always Free instances. Do not generate artificial load to avoid this. The recovery runbook below rebuilds the server in minutes.

## 2. Bootstrap the server (once)

From the administrator's machine:

```bash
scp -r deploy ubuntu@<server-ip>:~/portpose-deploy
ssh ubuntu@<server-ip> 'sudo ~/portpose-deploy/server/setup-server.sh <certificate-contact-email>'
```

This installs Caddy from its official apt repository, creates the `deploy` user (key login only, may only run `systemctl reload caddy` through sudo), creates `/srv/portpose/{releases,incoming}`, installs `portpose-release`, stores the certificate contact in `/etc/default/caddy` (root only), opens 80/443 in the host firewall before the image's REJECT rule and disables SSH password, keyboard-interactive and root login. The SSH policy is written to `/etc/ssh/sshd_config.d/00-portpose.conf` (OpenSSH keeps the first value it reads, so it must sort before files such as `50-cloud-init.conf`), and setup stops unless `sshd -T` shows the policy in effect, including for `root`, `deploy` and `ubuntu` connections.

On a server bootstrapped before v1.1.3 (policy in `60-portpose.conf`), check the effective settings once:

```bash
ssh ubuntu@<server-ip> 'sudo sshd -T -C user=root,host=x,addr=192.0.2.1 | grep -E "^(passwordauthentication|kbdinteractiveauthentication|permitrootlogin) "'
```

All three must say `no`. If not: `sudo mv /etc/ssh/sshd_config.d/60-portpose.conf /etc/ssh/sshd_config.d/00-portpose.conf && sudo sshd -t && sudo systemctl reload ssh`, then check again. Also reinstall the release manager: `sudo install -m 0755 deploy/server/portpose-release /usr/local/bin/portpose-release`.

### Photos-processed counter (v1.2.0, once per server)

`setup-server.sh` installs it on a new server. On the existing server (bootstrapped before v1.2.0), run once:

```bash
ssh ubuntu@<server-ip> 'rm -rf ~/portpose-deploy'   # scp -r nests into an existing folder
scp -r deploy ubuntu@<server-ip>:~/portpose-deploy
ssh ubuntu@<server-ip> 'sudo ~/portpose-deploy/server/setup-counter.sh'
curl -s https://portpose.com/api/photos-processed      # {"count": N}
```

The script installs `/usr/local/bin/portpose-counter` and `portpose-counter.service` (DynamicUser, read-only system, loopback only), checks it answers, validates the new Caddyfile, installs it (without the `email` option when no certificate contact is set, as on the live server; the old one is kept as `/etc/caddy/Caddyfile.before-counter`) and reloads Caddy. Order with the site release does not matter: until the counter answers, the homepage shows the starting figure 4,397 and downloads work as before.

The homepage shows 4,397 plus the stored number. Status: `systemctl status portpose-counter`. To set the stored number by hand: `sudo systemctl stop portpose-counter`, write the number to `/var/lib/private/portpose-counter/count`, start it again. Limits (in memory, per hour): 30 per client, 2,000 in total; change with `PORTPOSE_COUNTER_PER_IP` and `PORTPOSE_COUNTER_GLOBAL` in a unit drop-in.

Caddy's certificates and ACME account are kept in `/var/lib/caddy` (persistent across restarts and package upgrades).

## 3. DNS

- Canonical site: `https://portpose.com`. `www.portpose.com` and all HTTP requests redirect to it (301/308).
- At the registrar's DNS: an `A` record for `portpose.com` and for `www` pointing to the VM's public IPv4. Add `AAAA` only if IPv6 is configured and tested on the VM. Paid Oracle DNS hosting is not required.
- Change only those records. Keep MX, SPF, DKIM, DMARC and any verification TXT records as they are.
- Use a short TTL (300 s) during launch, then raise it.

## 4. Build and package a release

On a developer machine or CI runner, never on the small production VM:

```bash
git checkout main && git pull
git tag -a v1.0.0 -m "PortPose 1.0.0"      # every deployment maps to a tag
PW_CHANNEL=chrome scripts/package-release.sh   # or plain scripts/package-release.sh with Playwright Chromium
```

The script refuses a dirty tree or an untagged commit, installs from the lockfile, runs every gate, builds, writes `version.json`, generates `headers.caddy` for that exact build and writes `dist/portpose-v1.0.0.tar.gz` plus its `.sha256`. Keep the archive (and its checksum) in owner-approved storage outside the VM: it is the release record and the recovery source.

## 5. Deploy

```bash
PORTPOSE_SSH=deploy@<server-ip> deploy/deploy.sh dist/portpose-v1.0.0.tar.gz
```

What happens on the server (`portpose-release activate`):

0. An exclusive lock (`/srv/portpose/.lock`) is taken, so activate, rollback and pruning never overlap. A second deploy waits (up to 10 minutes) instead of racing.
1. Before extraction, the archive listing is rejected if any entry is not a regular file or directory (symlinks, hard links, devices, FIFOs) or has an absolute or `..` path. It is then unpacked into a unique `/srv/portpose/releases/.tmp-<name>.XXXXXX` and rejected if any required file is missing, anything other than single-link regular files and directories is present, `MANIFEST.sha256` does not list exactly the packaged files, any checksum fails, or `headers.caddy` is not exactly the generated `header { ... }` block (no other Caddy directives, no `{placeholders}`). The staging directory is always removed on failure.
2. The outgoing release's own fingerprinted assets (`_next/static/*`, as listed in its manifest) are copied in without overwriting, so an editor opened before the switch can still load its lazy chunks. Only manifest-listed files are carried, so this never cascades.
3. `current` is switched atomically to the new release; `previous` points to the one before.
4. Caddy is reloaded so it imports the new `headers.caddy` (CSP hashes for the new build). If the reload fails, the old release is restored automatically; on a first deployment the `current` pointer is removed again. Failures are recorded in `history.log` as `activate-failed`.
5. Old releases beyond the newest five (plus current and previous) are pruned.

The checksums only prove the archive is complete and unmodified since packaging; its authenticity comes from the operator uploading it over SSH from the machine that built it. Regression tests for all of the above: `bash tests/release/release-manager.test.sh` (runs in CI).

`deploy.sh` then runs `deploy/check-live.sh https://portpose.com <commit>`.

**First deployment only**: after the first `deploy.sh`, install the PortPose Caddyfile and reload:

```bash
ssh ubuntu@<server-ip> 'sudo cp /etc/caddy/Caddyfile.portpose /etc/caddy/Caddyfile && sudo systemctl reload caddy'
deploy/check-live.sh https://portpose.com
```

Caddy obtains the certificate automatically once DNS points at the VM and ports 80/443 are open.

### Cache rules (set in the Caddyfile)

| Path | Cache-Control | Why |
|---|---|---|
| `/_next/static/*` | `public, max-age=31536000, immutable` | File names contain a content hash. |
| `/mediapipe/*` | `public, max-age=604800` | Pinned, checksummed models and WASM. |
| `/api/photos-processed` | `no-store` (set by the counter) | Live number. |
| everything else (HTML, `version.json`, sitemap) | `no-cache` | A release switch is visible on the next navigation. |

Personal photo data is never cached: the app writes nothing to storage, IndexedDB or the Cache API, and there is no service worker.

## 6. Rollback

```bash
PORTPOSE_SSH=deploy@<server-ip> deploy/rollback.sh                 # back to the previous release
PORTPOSE_SSH=deploy@<server-ip> deploy/rollback.sh portpose-v1.0.0 # or any kept release
ssh deploy@<server-ip> portpose-release status                      # what is live and what is kept
```

Rollback is a symlink switch plus a Caddy reload: no rebuild, about one second. It takes the same lock as activate, and first copies the outgoing release's fingerprinted assets into the target release, so tabs opened on the newer release keep working. `/srv/portpose/history.log` records every switch.

## 7. Live checks (A10)

`deploy/check-live.sh https://portpose.com [expected-commit]` checks:

- every page, `sitemap.xml`, `robots.txt` and `version.json` return 200, including a direct route with a query
- unknown routes return 404 with the PortPose 404 page
- CSP (`connect-src 'self'`, `frame-ancestors 'none'`) on pages and on the 404
- nosniff, Referrer-Policy, Permissions-Policy, HSTS, and no `Server` header
- cache rules for HTML, `version.json` and fingerprinted assets
- model and WASM files are served
- the photos-processed counter answers (a WARN, not a failure, until `setup-counter.sh` has run) and other `/api/` paths return 404
- the deployed commit matches
- HTTP redirects to HTTPS, `www` redirects to the apex, and the certificate is readable

After the script, open the site on a phone and a computer: create one photo per format and download it.

## 8. Rehearsal without a server

```bash
ALLOW_UNTAGGED=1 SKIP_E2E=1 scripts/package-release.sh
PW_CHANNEL=chrome scripts/rehearse-deploy.sh dist/portpose-dev-<commit>.tar.gz
```

This runs the production Caddyfile in Docker (`caddy:2.11.9-alpine`) with `portpose-release` and performs:

1. Activate and run the live checks.
2. Switch to a second release while an editor tab is open. The old tab still loads face guidance, replaces the background and downloads.
3. Restart the container and check again.
4. Roll back.
5. Roll back to a named release.

Results are recorded in `docs/acceptance/`. HTTPS, the `www` redirect and certificates can only be checked on the real domain.

## 9. Recovery runbook

There are no customer-photo backups because PortPose never stores photos. Back up only: the release archives, `/etc/default/caddy` (certificate contact), the counter number (`/var/lib/private/portpose-counter/count`, optional) and the administrator SSH public keys. Store them in owner-approved storage outside the VM.

| Situation | Action |
|---|---|
| A bad release is live | `deploy/rollback.sh`, then fix forward with a new tag. |
| Counter shows only 4,397 | `systemctl status portpose-counter`, `journalctl -u portpose-counter -n 50`, then `sudo systemctl restart portpose-counter`. If the file was lost, the count restarts from 0 (the page then shows 4,397). |
| Caddy will not start | `sudo journalctl -u caddy -n 100`; `sudo caddy validate --config /etc/caddy/Caddyfile`; if `current` is broken, `portpose-release rollback`. |
| Certificate problem | Check DNS points at the VM and ports 80/443 are open in both the security list and iptables. Certificates are in `/var/lib/caddy`; if that directory was lost, Caddy re-issues on start (rate limits apply, so do not loop restarts). |
| VM lost, reclaimed or corrupted | Create a new VM (section 1), run `setup-server.sh` (section 2), `deploy.sh` the last good archive, install the Caddyfile, update the DNS `A` record if the IP changed, then run `check-live.sh`. |
| Public IP changed | Update the `A` (and `www`) records; wait for the TTL; `check-live.sh`. |
| Emergency fix made on the server | Commit the same change to the repository promptly and deploy a new tag so the server matches Git. |
| Clean up | Terminate unused instances and delete their boot volumes and reserved IPs so nothing outside Always Free remains. |

Restart persistence: the `caddy` systemd service is enabled; `current` survives reboots; certificates persist in `/var/lib/caddy`. Verify after first setup with `sudo reboot`, then `check-live.sh`.

## 10. Costs and limits (A11)

| Item | Cost | Notes |
|---|---|---|
| Oracle VM (A1 Flex, 1 OCPU, 4 GB, 50 GB boot) | $0 within Always Free | Owner checks remaining allowances in the home region. Idle instances may be reclaimed. |
| Outbound data | $0 within the Always Free monthly egress allowance | A first visit is about 0.3 MB compressed. Face guidance (WASM and model, about 8 MB compressed) loads only after a photo is added and is then cached for a week. |
| Caddy, certificates (Let's Encrypt or ZeroSSL) | $0 | |
| DNS | Registrar's existing DNS | No paid Oracle DNS. |
| Domain renewal | Owner's existing registrar cost | Separate from development. |
| AI or model APIs | $0 | Models run in the browser; no paid service is used. |
| GitHub Actions | Free minutes of the owner's plan | One job per push or pull request (about 5 minutes), read-only token, 3-day artifact retention, no deployment secrets. |
