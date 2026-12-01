# Design conventions

- Tokens live in `src/app/globals.css` (`@theme`): brand blues, accent teal (ad only), ink greys, status pairs
  (meets / attention / unable / blocked) that pass WCAG AA.
- Font: Inter variable, self-hosted (`src/app/fonts`), system fallback. Tabular numbers for sizes and bytes.
- Layout: container max 80rem, 16 px gutters on phones; tool is single column on phones, two columns from 1024 px.
- Touch targets >= 44 px; visible focus ring (3 px brand outline); `prefers-reduced-motion` respected.
- Status always icon + text, never colour alone.
- Phones: primary tool action in a sticky bottom bar; download placed directly under the preview.
- Advertisement: labelled card inside the hero, never covering the Create photo action; no popups or autoplay.
- Editor mat is dark slate so the crop edge is clear; guides are sky blue with a dark halo for contrast on any photo.
- No stock photos, flags or seals. Original wordmark and favicon (`src/components/ui/Wordmark.tsx`, `public/favicon.svg`).
