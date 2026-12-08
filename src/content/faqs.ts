export const FAQS: { q: string; a: string; source?: { label: string; href: string } }[] = [
  {
    q: 'Which format should I use for a U.S. passport or DS-160 visa photo?',
    a: 'For a paper U.S. passport application, choose the passport format and print the downloaded JPEG at 2 x 2 inches. For a DS-160 visa photo upload, choose the U.S. visa format. It creates a square JPEG of 600 x 600 pixels and up to 240,000 bytes. Check your embassy or consulate’s instructions to see whether you also need a print for your interview.',
    source: {
      label: 'U.S. Department of State visa photo requirements',
      href: 'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos.html',
    },
  },
  {
    q: 'Can I use an iPhone or Android phone to take my photo?',
    a: 'Yes. Have someone take your photo at eye level against a plain white or off-white wall. Keep filters and portrait effects off. Open PortPose on your phone and choose the original photo, or use the camera option when available. If your browser cannot read an iPhone HEIC file, export a JPEG copy.',
  },
  {
    q: 'Is PortPose really free?',
    a: 'Yes. There is no account, payment, email address, watermark or required advertisement click. The homepage shows one clearly labelled advertisement that you can ignore.',
  },
  {
    q: 'Is my photo uploaded anywhere?',
    a: 'No. Your browser opens, frames and saves the photo on your device. PortPose has no upload server and does not store photos, face measurements or file names. Closing the tab or choosing another photo discards the working copy.',
  },
  {
    q: 'Which files can I use?',
    a: 'JPEG and PNG photos up to 20 MB and 24 megapixels. HEIC photos work only where your browser can open them; otherwise export the photo as JPEG. SVG, GIF, WebP and animated images are not supported.',
  },
  {
    q: 'Can I make a passport photo for another country?',
    a: 'PortPose has country-specific checks for the two U.S. formats. For another country, look up the dimensions and photo rules published by its issuing authority. The Custom option creates a JPEG at the dimensions you enter, from 100 to 4,096 pixels per side and up to 16 megapixels. You will need to check it against that country’s rules yourself.',
  },
  {
    q: 'Will my photo be accepted?',
    a: 'The passport or visa authority makes the final decision. PortPose measures the file properties for your chosen format and estimates visual details such as head size, pose, glasses, lighting and background. You confirm details such as when the photo was taken. A U.S. photo can be downloaded once all the required checks are resolved.',
  },
  {
    q: 'What do the check results mean?',
    a: '"Meets this check" means the check passed on your final file. "Needs attention" means a framing change in Adjust fixes it. "Unable to assess reliably" means the result is uncertain or the check could not run: retry, retake, or, where offered, check the photo yourself and confirm. "Blocked: fix required" means the photo must be retaken or the file fixed. For U.S. formats, download stays locked until every required check is resolved.',
  },
  {
    q: 'Why can I not download my photo?',
    a: 'For U.S. formats PortPose releases the file only when every required check is met for that exact file. The status at the top of the check step says what to do: retake the photo (for example without glasses, against a plain white wall), adjust the framing, retry a check that could not finish, or confirm the remaining items. PortPose cannot validate the medical exception for glasses, so it does not release photos with glasses.',
  },
  {
    q: 'Can PortPose make my background white?',
    a: 'PortPose keeps the original background for both U.S. formats, whether you open an existing photo or take a new one. If your room or a shadow shows behind you, retake the photo against a plain white or off-white background in even light. The Custom format can make a separate white-background copy labelled as edited.',
  },
  {
    q: 'Does PortPose change my face or appearance?',
    a: 'No. It only rotates, crops, scales proportionally, straightens slightly and saves the file. The optional white background copy uses your own pixels and never smooths, relights or reshapes you.',
  },
  {
    q: 'How do I save the photo on my phone?',
    a: 'Tap Download JPEG and look in your browser’s downloads. On iPhone, check Downloads in the Files app. To add the image to Photos, choose Save to Photos or share when that button is available, then select Save Image.',
  },
  {
    q: 'Can I print the passport photo here?',
    a: 'No. PortPose supplies an image file only; printing and application services are not provided. The passport file is 600 x 600 px at 300 ppi, so printing it at 100% scale gives 2 x 2 inches.',
  },
  {
    q: 'Can I use this for online passport renewal?',
    a: 'For online U.S. passport renewal, upload your original digital photo to the State Department’s application and crop it there. PortPose’s passport format prepares a 2 x 2 inch photo for a paper application.',
    source: {
      label: 'State Department photo instructions for online passport renewal',
      href: 'https://travel.state.gov/en/passports/renew-replace/online/upload-digital-photo.html',
    },
  },
];
