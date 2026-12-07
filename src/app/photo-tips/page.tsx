import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({
  title: 'Photo tips for U.S. passport and visa photos',
  description:
    'How to take a good passport or visa photo at home: lighting, background, framing, glasses, expression, children and when to retake.',
  path: '/photo-tips/',
});

const TIPS = [
  {
    title: 'Background',
    items: [
      'Stand in front of a plain white or off-white wall with no pattern, texture or objects.',
      'Move about a step away from the wall to reduce shadows behind you.',
      'For U.S. formats, PortPose keeps your original background. If the background is not plain, retake the photo.',
    ],
  },
  {
    title: 'Lighting',
    items: [
      'Face a window or soft, even light. Avoid strong light from one side.',
      'Avoid shadows on your face and behind your head. Turn off the camera flash if it causes glare.',
      'Do not use filters, beauty modes or portrait effects on your phone.',
    ],
  },
  {
    title: 'Framing and pose',
    items: [
      'Ask someone else to take the photo from about 1.2 m (4 ft) away, at eye level.',
      'Look straight at the camera with both eyes open. For a visa, keep a neutral expression. For a passport, a closed-mouth smile is also fine.',
      'Leave space above your head and include your shoulders. PortPose crops; it cannot add missing parts.',
      'Keep your head straight. PortPose can straighten small tilts of up to 10 degrees.',
    ],
  },
  {
    title: 'Glasses, head coverings and clothing',
    items: [
      'Remove glasses for U.S. passport and visa photos unless you have a medical statement.',
      'Head coverings worn daily for religious or medical reasons are generally allowed if your full face is visible. Check the official guidance.',
      'Do not wear a uniform or clothing that looks like one, and avoid headphones.',
    ],
  },
  {
    title: 'Children and babies',
    items: [
      'Photograph the child alone. No other person, hands or toys should be visible.',
      'Lay a baby on a plain white sheet and take the photo from above.',
      'For a visa photo, have the child look straight ahead with eyes open. For a passport photo, a baby’s eyes may be partly open.',
    ],
  },
  {
    title: 'When to retake',
    items: [
      'Your head or chin is cut off, or there is not enough space above your head.',
      'The photo is blurry, dark, overexposed, or has red eyes or glare.',
      'Another person or a busy background is visible.',
      'The photo is older than six months or does not look like you today.',
    ],
  },
];

export default function PhotoTipsPage() {
  return (
    <>
      <PageHeader
        title="Photo tips"
        intro="A good original photo matters more than any editing. These tips help you take one at home with a phone."
      />
      <div className="container-page py-10">
        <div className="grid gap-4 md:grid-cols-2">
          {TIPS.map((t) => (
            <section key={t.title} className="card p-5" aria-labelledby={`tip-${t.title}`}>
              <h2 id={`tip-${t.title}`} className="text-lg font-semibold text-ink-900">
                {t.title}
              </h2>
              <ul className="mt-3 space-y-2 text-[0.9375rem] text-ink-700">
                {t.items.map((i) => (
                  <li key={i} className="flex gap-2">
                    <span
                      className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600"
                      aria-hidden="true"
                    />
                    <span>{i}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="mt-8 text-sm text-ink-600">
          These tips summarise official guidance and are not a substitute for it. See{' '}
          <Link href="/photo-sizes/" className="text-brand-600 underline underline-offset-2">
            Photo sizes
          </Link>{' '}
          for the official sources.
        </p>
      </div>
    </>
  );
}
