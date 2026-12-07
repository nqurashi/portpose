import Link from 'next/link';
import { ProsePage } from '@/components/ui/ProsePage';
import { getProfile } from '@/lib/profiles';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({
  title: 'U.S. passport photo size for paper applications',
  description:
    'Prepare a 2 × 2 inch U.S. passport photo for a paper application. Check head size, background and print settings, and see where online renewal differs.',
  path: '/photo-sizes/us-passport/',
});

export default function UsPassportPhotoGuide() {
  const { id, output } = getProfile('us-passport-2in');

  return (
    <ProsePage
      title="U.S. passport photo size for paper applications"
      intro="A paper U.S. passport application needs one color photo measuring 2 × 2 inches. On the finished print, your head should measure 1 to 1⅜ inches from chin to the top of your head."
    >
      <h2>How do I print my photo at the right size?</h2>
      <ol>
        <li>
          <Link href={`/create/?format=${id}`}>Prepare a U.S. passport photo file</Link> using your original
          picture. PortPose exports a {output.widthPx} × {output.heightPx} pixel JPEG at {output.densityPpi}{' '}
          pixels per inch.
        </li>
        <li>
          Set the print size to 2 inches wide and 2 inches high. Switch off any option that enlarges the image
          to fill the sheet. Use matte or glossy photo-quality paper.
        </li>
        <li>
          Measure the finished photo with a ruler. Check both the outside edges and the distance from your
          chin to the top of your head. If only the head size is wrong, adjust the crop before printing again.
        </li>
      </ol>
      <h2>Can I take my passport photo at home?</h2>
      <p>
        Yes. Ask someone to take a sharp color photo against a smooth white or off-white wall. Choose a spot
        where your face and the wall are evenly lit. Face the camera squarely, keep your mouth closed and your
        eyes open, and use a photo taken within the past six months. If the wall shows texture or shadows,
        retake the picture. Keep the original background and leave filters off.
      </p>
      <p>
        The State Department shows examples of framing, backgrounds and print quality in its{' '}
        <a href="https://travel.state.gov/en/passports/apply/help/photos.html">
          passport photo requirements for paper applications
        </a>
        .
      </p>
      <h2>What if I am renewing my U.S. passport online?</h2>
      <p>
        Start with the original digital photo and leave room around your head and shoulders. The online
        renewal application lets you position and crop the photo during upload. Use the State Department’s{' '}
        <a href="https://travel.state.gov/en/passports/renew-replace/online/upload-digital-photo.html">
          photo upload instructions for online renewal
        </a>
        .
      </p>
      <p>
        Applying for a visa? See the <Link href="/photo-sizes/us-visa/">U.S. visa photo guide</Link> or{' '}
        <Link href="/photo-sizes/">compare all PortPose photo sizes</Link>.
      </p>
      <p className="text-sm">
        Official guidance checked <time dateTime="2026-12-07">December 7, 2026</time>.
      </p>
    </ProsePage>
  );
}
