export const SITE = {
  name: 'PortPose',
  url: 'https://portpose.com',
  tagline: 'Free U.S. passport and visa photo files, prepared on your device',
  description:
    'Make a U.S. visa or 2 x 2 inch passport photo file for free in your browser. Crop, check and download a JPEG. Your photo never leaves your device. No sign-up, no watermark.',
  /** Owner-supplied operator and contact details (confirmed by Naeem, Dec 2 2026). */
  operator: {
    name: 'PortPose',
    location: 'Katy, Texas, USA',
    contactEmail: 'contact@portpose.com',
    whatsappDisplay: '+1 346 606 7575',
    /** wa.me link: a normal outbound link, no WhatsApp script or widget is loaded. */
    whatsappUrl: 'https://wa.me/13466067575',
  },
  lastRulesCheck: '2026-11-30',
  /** Last change to the privacy notice (on-device photo checks added). */
  privacyUpdated: '2026-12-04',
  termsUpdated: '2026-12-04',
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
