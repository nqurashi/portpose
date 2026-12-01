import { Suspense } from 'react';
import { pageMeta } from '@/lib/seo';
import { CreateTool } from '@/components/tool/CreateTool';

export const metadata = pageMeta({
  title: 'Create a passport or visa photo file',
  description:
    'Choose a format, add your photo, adjust the framing, check the file and download a JPEG. Free and private: your photo stays on your device.',
  path: '/create/',
});

export default function CreatePage() {
  return (
    <Suspense fallback={<div className="container-page py-16 text-ink-600">Loading the photo tool…</div>}>
      <CreateTool />
    </Suspense>
  );
}
