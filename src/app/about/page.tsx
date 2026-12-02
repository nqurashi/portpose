import Link from 'next/link';
import { ProsePage, PlaceholderNote } from '@/components/ui/ProsePage';
import { pageMeta } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata = pageMeta({
  title: 'About PortPose',
  description:
    'PortPose is a free, independent photo file tool for U.S. passport and visa photos that runs entirely in your browser.',
  path: '/about/',
});

export default function AboutPage() {
  return (
    <ProsePage title="About PortPose">
      <p>
        PortPose is a free website for preparing photo files on phones and computers. You choose a format,
        select a photo, adjust the framing, review the checks and download a JPEG. All processing happens in
        your browser.
      </p>
      <h2>Independent service</h2>
      <p>
        PortPose is not affiliated with, endorsed by or acting for the U.S. Department of State or any other
        government agency. It prepares an image file only. It does not submit applications, book appointments,
        print or mail photos.
      </p>
      <h2>Who runs PortPose</h2>
      <p>
        PortPose is operated by {SITE.operator.name}. Contact:{' '}
        <a href={`mailto:${SITE.operator.contactEmail}`}>{SITE.operator.contactEmail}</a>
      </p>
      {SITE.operator.placeholder && (
        <PlaceholderNote>Operator details are pending confirmation by the site owner.</PlaceholderNote>
      )}
      <h2>Advertising</h2>
      <p>
        The homepage shows a labelled advertisement for F1VisaExperts.com, a separate student admissions and
        visa interview preparation service. Using PortPose never requires clicking it. See the{' '}
        <Link href="/privacy/">privacy notice</Link> for what the link contains.
      </p>
      <h2>Open-source software</h2>
      <p>
        PortPose is built with open-source software, including Next.js and React (MIT), MediaPipe Tasks
        Vision with Google&apos;s Face Landmarker and Selfie Segmenter models (Apache 2.0), Zod (MIT), Lucide
        icons (ISC) and the Inter typeface (SIL Open Font License 1.1). The models run in your browser and
        are served from portpose.com. Full notices are kept with the PortPose source code.
      </p>
    </ProsePage>
  );
}
