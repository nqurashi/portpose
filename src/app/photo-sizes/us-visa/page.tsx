import Link from 'next/link';
import { ProsePage } from '@/components/ui/ProsePage';
import { getProfile } from '@/lib/profiles';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({
  title: 'DS-160 photo size and U.S. visa photo requirements',
  description:
    'Check the DS-160 photo dimensions, JPEG file size, head position and background. Learn how to confirm your upload and when a printed visa photo is needed.',
  path: '/photo-sizes/us-visa/',
});

export default function UsVisaPhotoGuide() {
  const { id, output } = getProfile('us-visa');

  return (
    <ProsePage
      title="DS-160 photo size and U.S. visa photo requirements"
      intro="The DS-160 digital photo must be a square color JPEG. Each side must measure 600 to 1,200 pixels, and the file must be 240 KB or smaller."
    >
      <h2>What file should I upload?</h2>
      <p>
        Choose 24-bit sRGB color, the color format most digital cameras use. The State Department recommends a
        compression ratio of 20 to 1 or less. PortPose prepares a {output.widthPx} × {output.heightPx} pixel
        JPEG and caps the file at {output.maxBytes?.toLocaleString('en-US')} bytes.{' '}
        <Link href={`/create/?format=${id}`}>Prepare a DS-160 photo file</Link>.
      </p>
      <p>
        See the State Department’s{' '}
        <a href="https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos/digital-image-requirements.html">
          digital image specifications
        </a>
        .
      </p>
      <h2>How much of the frame should my head fill?</h2>
      <p>
        From your chin to the top of your hair, your head should fill 50% to 69% of the photo’s height. Center
        your face, look straight at the camera and leave space around your head. Start with a photo taken
        within the past six months against a plain white or off-white background. If there is a shadow behind
        you, change the lighting and retake the photo. Compare your framing with the State Department’s{' '}
        <a href="https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos/photo-composition-template.html">
          visa photo composition template
        </a>
        .
      </p>
      <h2>How do I know my DS-160 photo uploaded?</h2>
      <p>
        Look at the photo box on your DS-160 confirmation page. If it shows your picture, the upload
        succeeded. An X means the upload failed. In that case, follow your embassy or consulate’s instructions
        for bringing a printed photo with your confirmation page. See the{' '}
        <a href="https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/forms/ds-160-online-nonimmigrant-visa-application/ds-160-faqs.html">
          official DS-160 photo upload FAQ
        </a>
        .
      </p>
      <h2>When do I need printed visa photos?</h2>
      <p>
        Some embassies and consulates request a print for a nonimmigrant visa interview even after a
        successful upload. For a DS-260 immigrant visa interview, the State Department calls for two identical
        2 × 2 inch prints on photo-quality paper. Follow your appointment instructions and check the{' '}
        <a href="https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos.html">
          requirements for your visa category
        </a>
        .
      </p>
      <p>
        Preparing a U.S. passport application? See the{' '}
        <Link href="/photo-sizes/us-passport/">2 × 2 inch passport photo guide</Link> or{' '}
        <Link href="/photo-sizes/">compare all PortPose photo sizes</Link>.
      </p>
      <p className="text-sm">
        Official guidance checked <time dateTime="2026-12-07">December 7, 2026</time>.
      </p>
    </ProsePage>
  );
}
