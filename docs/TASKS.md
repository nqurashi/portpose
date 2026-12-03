# Tasks

## Milestones
- [x] M0 Initial commit on `main`
- [x] M1 Foundation and export core (PR #1): scaffold, CI, pages, hero banner, profiles, photo core, basic tool flow
- [x] M2 Face guidance, estimated checks, review checklist, child option, background tool, share fallback, result referral
- [x] M3 Release hardening: accessibility suite and fixes, CSP and layout-shift fixes, Caddy config, release packaging,
  deploy, rollback, live checks, server bootstrap, local deployment rehearsal, notices, acceptance evidence, v1.0.0 tag
- [x] Live deployment on Oracle Always Free A1 (163.192.193.213), preview https://163-192-193-213.sslip.io
- [x] v1.1.0 owner feedback (Dec 2): F1VisaExperts banner artwork (whole banner clickable), navy header and footer,
  wider side margins, owner logo, contact details, webcam option on computers
- [x] portpose.com live (GoDaddy A @ to 163.192.193.213, www CNAME), Let's Encrypt via Caddy, `deploy/check-live.sh https://portpose.com` all passed
- [x] v1.1.1 (Dec 3): editor drag works side to side at 100 % (zoom assist keeps the frame covered), sky blue header
  and footer, hero banner back beside the text, camera Capture waits for the first frame
- [x] v1.1.2 (Dec 3): share links row in the header (8 networks), pushed straight to main and deployed (owner asked for no PR)
- [x] v1.2.0 (Dec 3): live "Free Photos Processed" counter in the hero, starting at 4,397 (owner request)
- [x] v1.1.3 (Dec 3): all 14 findings of the client's code and security review fixed with regression tests (see RELEASES.md)

## Open owner items (placeholders in code are marked)
- [x] v1.2.0 live on portpose.com (Dec 3, 6ab10f2): counter service running, Caddyfile updated (no email option, as before), hero shows 4,397 plus live count.
- Optional: set a certificate contact email in `/etc/default/caddy` (empty today; Caddy renews without it).
- [x] v1.1.3 live on portpose.com (Dec 3, 87372bd): SSH effective settings checked (all `no`), policy moved to `00-portpose.conf`, release manager reinstalled, check-live all passed.
- Optional: protect `main` on GitHub and pin Actions by commit SHA.
- Optional: signed releases (for example minisign) if anyone other than the owner will ever upload archives; today authenticity rests on the SSH upload.
- Governing law for the Terms (not stated; owner to confirm, operator is in Katy, Texas)
- Logo as SVG or PNG with real transparency (the supplied JPEG had a painted checkerboard; the mark was cut out by colour)
- Real iPhone Safari and Android Chrome tester; consented or licensed test photos (A3, A7)

## Needs a real device (cannot be automated here)
- A7: iPhone Safari and Android Chrome download and Save to Photos behaviour, model timings on phones.
- A3: background edge quality across hair types, skin tones, head coverings (needs consented or licensed photos).
