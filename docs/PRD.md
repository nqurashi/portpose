# PortPose PRD (Iteration 1, v3 scope)

Authority: owner's "PortPose Iteration 1 Revised Project Plan v3" (2026-11-30). Scope is U.S. only.

## Goal
A free, fast, private website that turns a user's own photo into a correctly sized JPEG file for a U.S. visa
application, a U.S. passport printed application (2 x 2 in), or a custom size.

## Formats (profiles/*.json)
| Profile | Output | File rules | Background |
|---|---|---|---|
| `us-visa` | 600 x 600 px JPEG, sRGB | <= 240,000 B; compression ratio <= 20:1 (so >= 54,000 B, PortPose-derived) | Original kept |
| `us-passport-2in` | 600 x 600 px JPEG at 300 ppi JFIF | no byte limit | Original kept |
| `custom` | 100..4,096 px per side, <= 16 MP | none | Original, or optional white replacement (labelled edited copy) |

## Journey
1. Choose format and read short guidance. 2. Select or take a photo. 3. Position and crop with guides.
4. Optional (Custom) white background copy with before/after review. 5. Review checks and preview the exact file.
6. Download. Offer another photo, reset, optional referral.

## Must
- Free: no account, payment, email, watermark or ad click.
- Photo data never leaves the device; no app storage of photo data.
- Only orient, crop, proportional scale, small rotate, encode (plus white background in Custom).
- Never claim approval, guarantees or scores. Check labels: Meets this check, Needs attention, Unable to assess reliably, Blocked — fix required.
- Homepage hero F1VisaExperts advertisement, labelled, fixed UTM, new tab.
- Passport label: "PortPose supplies an image file only; printing and application services are not provided."

## Out of scope
Applications, renewals, printing, accounts, payments, databases, PDF/print sheets, transparent PNG, colour
pickers, mask painting, beauty filters, other countries, analytics collectors.

## Acceptance (A1..A13)
See the owner's plan section 11. Evidence is tracked in docs/TASKS.md and the release record.
