import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { RisingText } from '@/components/RisingText';
import type { Accent } from '@/lib/categories';

const GLOW = {
  sakura:
    'radial-gradient(640px 360px at 80% 10%, rgba(255,79,163,0.28), transparent 70%), radial-gradient(500px 300px at 0% 100%, rgba(63,230,224,0.10), transparent 70%)',
  aqua: 'radial-gradient(640px 360px at 80% 10%, rgba(63,230,224,0.24), transparent 70%), radial-gradient(500px 300px at 0% 100%, rgba(255,79,163,0.12), transparent 70%)',
  gold: 'radial-gradient(640px 360px at 80% 10%, rgba(255,178,62,0.24), transparent 70%), radial-gradient(500px 300px at 0% 100%, rgba(255,79,163,0.12), transparent 70%)',
};

const TITLE_GLOW = { sakura: 'rgba(255,79,163,0.4)', aqua: 'rgba(63,230,224,0.35)', gold: 'rgba(255,178,62,0.35)' };

const FADE = 'linear-gradient(to bottom, black 45%, transparent)';

/** Big neon page heading with optional breadcrumb trail and extras below. */
export function PageIntro({
  title,
  intro,
  crumbs,
  accent = 'sakura',
  children,
}: {
  title: string;
  intro?: ReactNode;
  crumbs?: [href: string, label: string][];
  accent?: Accent;
  children?: ReactNode;
}) {
  return (
    <section className="relative isolate">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: GLOW[accent], maskImage: FADE, WebkitMaskImage: FADE }}
      />
      <div className="mx-auto max-w-[1440px] px-5 pb-8 pt-8 md:px-12 md:pb-12 md:pt-14">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-5 text-sm text-haze">
            <ol className="flex flex-wrap items-center gap-2">
              {crumbs.map(([href, label]) => (
                <li key={href} className="flex items-center gap-2">
                  <Link href={href} className="hover:text-paper">
                    {label}
                  </Link>
                  <span aria-hidden="true">/</span>
                </li>
              ))}
              <li aria-current="page" className="text-paper">
                {title}
              </li>
            </ol>
          </nav>
        )}
        <h1
          className="font-display text-[44px] leading-[0.95] md:text-[clamp(56px,7vw,104px)]"
          style={{ textShadow: `0 0 40px ${TITLE_GLOW[accent]}` }}
        >
          <RisingText lines={[title]} stagger={35} />
        </h1>
        {intro && (
          <p className="fade-in mt-4 max-w-2xl text-[17px] text-haze md:text-lg" style={{ animationDelay: '0.4s' }}>
            {intro}
          </p>
        )}
        {children && (
          <div className="fade-in mt-6" style={{ animationDelay: '0.55s' }}>
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
