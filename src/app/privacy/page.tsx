import { ProsePage } from '@/components/ui/ProsePage';
import { ContactDetails } from '@/components/ui/ContactDetails';
import { pageMeta } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata = pageMeta({
  title: 'Privacy notice',
  description:
    'How PortPose handles your photo: processed only in your browser, never uploaded, stored or tracked.',
  path: '/privacy/',
});

export default function PrivacyPage() {
  return (
    <ProsePage title="Privacy notice" intro={`Last updated ${SITE.privacyUpdated}.`}>
      <h2>Your photo stays on your device</h2>
      <p>
        When you choose a photo, your browser opens it locally. Framing, face guidance, the optional white
        background copy, checks and the final JPEG are all produced on your device. PortPose has no upload
        server and does not receive your photo, previews, masks, face measurements or file names.
      </p>
      <h2>What PortPose does not store</h2>
      <ul>
        <li>
          PortPose does not save your photo or derived data in browser storage such as local storage,
          IndexedDB or app caches.
        </li>
        <li>
          Choosing another photo or closing the tab releases the working copy. Your browser and operating
          system may keep temporary data outside PortPose’s control.
        </li>
        <li>The photo you download is saved only where you choose.</li>
      </ul>
      <h2>Face guidance and background tool</h2>
      <p>
        PortPose uses on-device models (MediaPipe) served from portpose.com to estimate face position, to run
        the automatic photo checks (head pose, eyes, expression, glasses, background) on your final file, and to
        separate you from the background when you ask for a white background copy. Results are kept in memory
        only for the current page and are discarded when you leave. The models run in your
        browser. They do not identify you or infer personal traits. The site blocks the models from sending
        data to any other service.
      </p>
      <h2>No analytics, trackers or ad networks</h2>
      <p>
        PortPose does not use analytics, session replay, tracking pixels, advertising networks or third-party
        cookies. Static website files, including the models and fonts, are served from portpose.com and may be
        cached by your browser.
      </p>
      <h2>Photos processed counter</h2>
      <p>
        The homepage shows how many free photos have been processed. When you download a photo, your browser
        sends one empty request to portpose.com that adds one to that number (once per photo). The request
        contains no photo, preview, measurement, file name, format or anything you enter. The counter stores
        only the total. It does not record IP addresses or set cookies.
      </p>
      <h2>Server logs</h2>
      <p>
        The web server records minimal technical information needed to deliver and protect the site (such as
        the requested page and time). Requests never contain photo data. Logs are kept for a short period and
        are not used for profiling.
      </p>
      <h2>Advertisement link</h2>
      <p>
        The F1VisaExperts advertisement is a normal link that opens in a new tab with fixed campaign
        parameters (utm_source=portpose, utm_medium=referral, utm_campaign=free_photo_tool and the placement).
        It never includes your photo, measurements, file names or anything you enter. F1VisaExperts.com has
        its own privacy policy.
      </p>
      <h2>Contact</h2>
      <p>
        Questions about this notice: {SITE.operator.name}, {SITE.operator.location}.
      </p>
      <ContactDetails />
    </ProsePage>
  );
}
