export const SITE = {
  name: 'PortPose',
  url: 'https://portpose.com',
  tagline: 'Free U.S. passport and visa photo files, prepared on your device',
  description:
    'Make a U.S. visa or 2 x 2 inch passport photo file for free in your browser. Crop, check and download a JPEG. Your photo never leaves your device. No sign-up, no watermark.',
  /** Owner-supplied operator details. Placeholders until Naeem confirms (tracked in TASKS.md). */
  operator: {
    name: 'PortPose',
    contactEmail: 'contact@portpose.com',
    placeholder: true,
  },
  lastRulesCheck: '2026-11-30',
} as const;

export const NAV_MAIN = [
  { href: '/create/', label: 'Create Photo' },
  { href: '/photo-sizes/', label: 'Photo Sizes' },
  { href: '/photo-tips/', label: 'Photo Tips' },
  { href: '/faq/', label: 'FAQs' },
] as const;

export const NAV_FOOTER = [
  { href: '/about/', label: 'About' },
  { href: '/privacy/', label: 'Privacy' },
  { href: '/terms/', label: 'Terms' },
] as const;
