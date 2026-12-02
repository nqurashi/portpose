# Design conventions

- Tokens live in `src/app/globals.css` (`@theme`): brand blues, sky blue `skyband` (header and footer, owner request Dec 3) with navy text, navy for the banner button, accent teal, ink greys, status pairs
  (meets / attention / unable / blocked) that pass WCAG AA.
- Font: Inter variable, self-hosted (`src/app/fonts`), system fallback. Tabular numbers for sizes and bytes.
- Layout: container max 80rem, side padding 20 px on phones, 32 px from 640 px, 48 px from 1024 px, 64 px from 1440 px; tool is single column on phones, two columns from 1024 px.
- Touch targets >= 44 px; visible focus ring (3 px brand outline, navy on the sky blue header and footer via `.on-sky`); `prefers-reduced-motion` respected.
- Status always icon + text, never colour alone.
- Phones: primary tool action in a sticky bottom bar; download placed directly under the preview.
- Share row: above the sticky header, same sky blue, white 32 px tiles with navy glyphs, "Share PortPose:" ("Share:" on phones), links only (`src/components/ui/ShareLinks.tsx`).
- Advertisement: owner-supplied F1VisaExperts banner artwork (`public/ads`, WebP 800/1600 + JPEG fallback), beside the hero text from 1024 px (about 40 % of the row), below it on phones,
  labelled `Advertisement: F1VisaExperts.com`; the whole banner and the Visit button open
  https://f1visaexperts.com/ with fixed UTM values in a new tab. Never covers Create photo; no popups or autoplay.
- Editor mat is dark slate so the crop edge is clear; guides are sky blue with a dark halo for contrast on any photo.
- No stock photos, flags or seals in PortPose UI. Owner logo mark (teal P) in `public/brand`, favicons in `public/`
  (`src/components/ui/Wordmark.tsx`).
- Camera: phones use the native camera through the file input; computers get a webcam dialog (`CameraDialog.tsx`)
  only when a camera exists. The stream stays in the tab, is never recorded and stops when the dialog closes.
