import { ProsePage } from '@/components/ui/ProsePage';
import { ContactDetails } from '@/components/ui/ContactDetails';
import { pageMeta } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata = pageMeta({
  title: 'Terms of use',
  description: 'Terms for using the free PortPose photo file tool.',
  path: '/terms/',
});

export default function TermsPage() {
  return (
    <ProsePage title="Terms of use" intro={`Last updated ${SITE.termsUpdated}.`}>
      <h2>The service</h2>
      <p>
        PortPose is a free tool that prepares photo files in your browser. It supplies an image file only. It
        does not provide application, renewal, printing, mailing or government submission services.
      </p>
      <h2>No guarantee of acceptance</h2>
      <p>
        PortPose checks the technical properties of the file it creates and, for U.S. formats, runs automatic
        photo checks on that exact file before it can be downloaded. These checks are measurements on your
        device, not a government decision. PortPose does not approve photos. The receiving authority decides whether a photo is
        acceptable. Always check the current official requirements before you apply.
      </p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>Use photos you have the right to use, and a recent photo that shows your true appearance.</li>
        <li>Answer the confirmations truthfully and review the result yourself before using the file.</li>
        <li>Do not use the edited white background copy where digital background changes are not allowed.</li>
      </ul>
      <h2>Independent service</h2>
      <p>PortPose is not affiliated with the U.S. Department of State or any government agency.</p>
      <h2>Advertising</h2>
      <p>
        Advertised services are provided by third parties under their own terms. PortPose does not guarantee
        their outcomes.
      </p>
      <h2>Liability</h2>
      <p>
        PortPose is provided “as is”, without warranties, to the extent permitted by law. The operator is not
        liable for rejected applications, fees or delays arising from use of the tool.
      </p>
      <h2>Contact</h2>
      <p>
        {SITE.operator.name}, {SITE.operator.location}.
      </p>
      <ContactDetails />
    </ProsePage>
  );
}
