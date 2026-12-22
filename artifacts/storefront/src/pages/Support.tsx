import { useId, useState } from 'react';
import { Link } from 'wouter';
import { ArrowRight, Clock, Copy, Mail, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { SITE } from '@/content/site';
import { IS_CLAUDE_PREVIEW } from '@/lib/preview';
import { PageIntro } from '@/components/PageIntro';

/** Builds a mailto: link so the message opens, pre-filled, in the customer's own email app. */
function buildSupportMailto({
  subject,
  message,
  orderNumber,
}: {
  subject: string;
  message: string;
  orderNumber: string;
}) {
  const order = orderNumber.trim();
  const fullSubject = order ? `[Order ${order}] ${subject.trim()}` : subject.trim();
  const body = order ? `Order number: ${order}\n\n${message.trim()}` : message.trim();
  return `mailto:${SITE.supportEmail}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(body)}`;
}

const HELP_LINKS: [href: string, label: string, hint: string][] = [
  ['/pages/faq', 'Questions and answers', 'Sizing, care, checkout and more'],
  ['/pages/shipping-policy', 'Shipping', 'Where we ship and how long it takes'],
  ['/pages/return-policy', 'Returns', 'What to do if something arrives wrong'],
];

export default function Support() {
  const { toast } = useToast();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [orderNumber, setOrderNumber] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (IS_CLAUDE_PREVIEW) {
      toast({
        title: 'Sending is off in this preview',
        description: `On the real site this opens the customer's email app, addressed to ${SITE.supportEmail}.`,
      });
      return;
    }
    // Fields are kept (not cleared) so the customer can copy them if no email app opens.
    window.location.href = buildSupportMailto({ subject, message, orderNumber });
    toast({
      title: 'Opening your email app',
      description: `Your message is ready, just press send. If nothing opened, email us at ${SITE.supportEmail}.`,
    });
  };

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SITE.supportEmail);
      toast({ title: 'Email address copied', description: SITE.supportEmail });
    } catch {
      toast({ title: 'Our email address', description: SITE.supportEmail });
    }
  };

  return (
    <div className="pb-24">
      <PageIntro
        title="How can we help?"
        accent="aqua"
        intro="Questions about sizing, an order or anything else. Write to us and a real person will get back to you."
      />

      <div className="mx-auto grid max-w-[1440px] gap-8 px-5 md:px-12 lg:grid-cols-12 lg:gap-12">
        <form onSubmit={handleSubmit} className="rounded-3xl bg-plum p-6 ring-1 ring-paper/10 md:p-10 lg:col-span-7">
          <h2 className="font-display text-2xl md:text-3xl">Send us a message</h2>
          <p className="mt-2 text-haze">This opens your own email app with everything filled in.</p>
          <div className="mt-8 space-y-5">
            <Field
              label="Order number"
              optional
              value={orderNumber}
              onChange={setOrderNumber}
              placeholder="#1001"
              autoComplete="off"
            />
            <Field
              label="Subject"
              value={subject}
              onChange={setSubject}
              required
              placeholder="Which size should I get?"
            />
            <Field label="Message" value={message} onChange={setMessage} required multiline />
          </div>
          <button type="submit" className="btn btn-primary mt-8 w-full sm:w-auto">
            <Send className="h-5 w-5" aria-hidden="true" /> Write the email
          </button>
        </form>

        <div className="flex flex-col gap-5 lg:col-span-5">
          <div className="rounded-3xl bg-plum/70 p-6 ring-1 ring-paper/10 md:p-8">
            <h2 className="font-display text-xl">Email us directly</h2>
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-night/60 p-3 pl-4">
              <Mail className="h-5 w-5 shrink-0 text-aqua" aria-hidden="true" />
              <a href={`mailto:${SITE.supportEmail}`} className="min-w-0 flex-1 break-all font-bold hover:text-aqua">
                {SITE.supportEmail}
              </a>
              <button
                type="button"
                onClick={copyEmail}
                aria-label="Copy email address"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-haze transition-colors hover:bg-aqua/15 hover:text-aqua"
              >
                <Copy className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-4 flex gap-3 text-haze">
              <Clock className="mt-1 h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
              <span>We answer Monday to Friday, 9am to 5pm Eastern time, usually within 1 to 2 days.</span>
            </p>
          </div>

          <nav aria-label="Help pages" className="rounded-3xl bg-plum/70 p-3 ring-1 ring-paper/10">
            <ul>
              {HELP_LINKS.map(([href, label, hint]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="group flex items-center gap-4 rounded-2xl p-4 transition-colors hover:bg-paper/5"
                  >
                    <span className="flex-1">
                      <span className="block font-bold group-hover:text-aqua">{label}</span>
                      <span className="block text-sm text-haze">{hint}</span>
                    </span>
                    <ArrowRight
                      className="h-5 w-5 text-haze transition-transform group-hover:translate-x-1 group-hover:text-aqua"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  optional,
  required,
  multiline,
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
  required?: boolean;
  multiline?: boolean;
  placeholder?: string;
  autoComplete?: string;
}) {
  const id = useId();
  const cls =
    'w-full rounded-2xl bg-night/70 px-4 py-3.5 text-paper ring-1 ring-paper/15 placeholder:text-haze/50 transition-shadow focus:outline-none focus:ring-2 focus:ring-aqua';
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-bold">
        {label} {optional && <span className="font-normal text-haze">(if you have one)</span>}
      </label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={6}
          required={required}
          placeholder={placeholder}
          className={`${cls} resize-y`}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={cls}
        />
      )}
    </div>
  );
}
