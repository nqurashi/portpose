import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export const dynamic = 'force-static';

const PATHS = ['/', '/create/', '/photo-sizes/', '/photo-tips/', '/faq/', '/about/', '/privacy/', '/terms/'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((p) => ({
    url: new URL(p, SITE.url).toString(),
    lastModified: SITE.lastRulesCheck,
    changeFrequency: 'monthly',
    priority: p === '/' ? 1 : p === '/create/' ? 0.9 : 0.6,
  }));
}
