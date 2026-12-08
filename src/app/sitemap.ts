import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export const dynamic = 'force-static';

const PATHS = [
  '/',
  '/create/',
  '/photo-sizes/',
  '/photo-sizes/us-passport/',
  '/photo-sizes/us-visa/',
  '/photo-tips/',
  '/faq/',
  '/about/',
  '/privacy/',
  '/terms/',
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({ url: new URL(path, SITE.url).href }));
}
