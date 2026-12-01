import type { Metadata } from 'next';
import { SITE } from './site';

export function pageMeta(opts: { title: string; description: string; path: string }): Metadata {
  const url = new URL(opts.path, SITE.url).toString();
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: url },
    openGraph: {
      title: opts.title,
      description: opts.description,
      url,
      siteName: SITE.name,
      type: 'website',
    },
    twitter: { card: 'summary', title: opts.title, description: opts.description },
  };
}
