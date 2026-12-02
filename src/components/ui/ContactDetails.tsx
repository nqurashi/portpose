import { Mail, MapPin, MessageCircle } from 'lucide-react';
import { SITE } from '@/lib/site';

/**
 * Operator contact details, used in the footer and on About, Privacy and Terms.
 * Plain links only: mailto and a wa.me link (new tab). No chat widget or script.
 */
export function ContactDetails({ inverse = false }: { inverse?: boolean }) {
  const o = SITE.operator;
  const icon = `h-4 w-4 shrink-0 ${inverse ? 'text-navy-800' : 'text-brand-700'}`;
  const link = `min-w-0 [overflow-wrap:anywhere] ${inverse ? 'text-navy-800 hover:text-navy-900 hover:underline' : ''}`;
  return (
    <ul className={`contact-list space-y-1.5 text-sm ${inverse ? 'text-navy-800' : 'text-ink-700'}`} data-testid="contact-details">
      <li className="flex min-h-9 items-center gap-2">
        <MapPin className={icon} aria-hidden="true" />
        <span className="min-w-0">
          <span className="sr-only">Location: </span>
          {o.location}
        </span>
      </li>
      <li className="flex min-h-9 items-center gap-2">
        <Mail className={icon} aria-hidden="true" />
        <a href={`mailto:${o.contactEmail}`} className={link}>
          <span className="sr-only">Email: </span>
          {o.contactEmail}
        </a>
      </li>
      <li className="flex min-h-9 items-center gap-2">
        <MessageCircle className={icon} aria-hidden="true" />
        <a href={o.whatsappUrl} target="_blank" rel="noopener noreferrer" className={link}>
          WhatsApp: {o.whatsappDisplay}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </li>
    </ul>
  );
}
