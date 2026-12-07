import Link from 'next/link';
import { Suspense } from 'react';
import { pageMeta } from '@/lib/seo';
import { CreateTool } from '@/components/tool/CreateTool';

export const metadata = pageMeta({
  title: 'Free U.S. passport and visa photo maker',
  description:
    'Crop a photo for a 2 × 2 inch U.S. passport print or a DS-160 visa upload. Check the result and download a JPEG in your browser. Your photo stays on your device.',
  path: '/create/',
});

export default function CreatePage() {
  return (
    <div className="container-page min-h-[calc(100dvh-4rem)] py-6 sm:py-10">
      <h1
        id="tool-heading"
        tabIndex={-1}
        className="text-2xl font-bold text-ink-900 outline-none sm:text-[1.75rem]"
      >
        Create your passport or visa photo file
      </h1>
      <p className="my-2 max-w-3xl text-ink-600">
        Crop a photo for a{' '}
        <Link href="/photo-sizes/us-passport/" className="text-brand-700 underline">
          2 × 2 inch U.S. passport print
        </Link>{' '}
        or a{' '}
        <Link href="/photo-sizes/us-visa/" className="text-brand-700 underline">
          DS-160 visa upload
        </Link>
        , or enter a custom size. Your photo stays on your device.
      </p>
      <Suspense
        fallback={
          <p className="py-4 text-ink-600" role="status">
            Loading the photo tool…
          </p>
        }
      >
        <CreateTool />
      </Suspense>
      <noscript>Enable JavaScript in your browser to select, crop and save a photo.</noscript>
    </div>
  );
}
