export const FAQS: { q: string; a: string }[] = [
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
    q: 'Which formats are supported?',
    a: 'The U.S. visa digital photo (600 x 600 px, up to 240,000 bytes), a U.S. passport photo file for printed applications (600 x 600 px at 300 ppi, for a 2 x 2 inch print) and a custom size from 100 to 4,096 px per side.',
  },
  {
    q: 'Will my photo be accepted?',
    a: 'PortPose cannot promise that. For U.S. formats it checks the exact file it creates: the file properties (size, type, bytes, density) and the photo itself (one face, head size, eye position, facing the camera, eyes open, expression, glasses, plain white background, lighting, sharpness). Download unlocks only when every required check is met and you have confirmed the facts a photo cannot show, such as when it was taken. The authority that receives your photo makes the final decision.',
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
    a: 'Only in the Custom format, as a separate copy labelled as edited. U.S. passport guidance asks you to retake a photo with an unsuitable background rather than change it digitally, so PortPose keeps the original background for both U.S. formats.',
  },
  {
    q: 'Does PortPose change my face or appearance?',
    a: 'No. It only rotates, crops, scales proportionally, straightens slightly and saves the file. The optional white background copy uses your own pixels and never smooths, relights or reshapes you.',
  },
  {
    q: 'How do I save the photo on my phone?',
    a: 'Tap Download. On iPhone, the photo may open in a preview or the Files app; use Share and then Save Image, or save it to Files. On Android it is saved to Downloads. PortPose cannot save directly to your photo library.',
  },
  {
    q: 'Can I print the passport photo here?',
    a: 'No. PortPose supplies an image file only; printing and application services are not provided. The passport file is 600 x 600 px at 300 ppi, so printing it at 100% scale gives 2 x 2 inches.',
  },
  {
    q: 'Can I use this for online passport renewal?',
    a: 'The passport format is a photo file for printed applications. It is not an online renewal upload workflow. Follow the instructions of the service you use.',
  },
];
