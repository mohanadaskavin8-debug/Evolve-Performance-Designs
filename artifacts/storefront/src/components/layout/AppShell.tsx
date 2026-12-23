import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, ShoppingBag, UserRound, X } from 'lucide-react';
import { SITE } from '@/content/site';
import { useCart } from '@/lib/cart';
import { useAccount } from '@/lib/account';
import { cn } from '@/lib/utils';
import { usePageHue } from '@/lib/pageTheme';
import TokyoNight from '@/components/TokyoNight';

const LOGO = `${import.meta.env.BASE_URL}brand/ep-logo-white.png`;

const NAV = [
  { href: '/category/lifting-straps', label: 'Lifting Straps' },
  { href: '/category/wrist-wraps', label: 'Wrist Wraps' },
  { href: '/category/elbow-wraps', label: 'Elbow Wraps' },
  { href: '/products', label: 'All designs' },
  { href: '/support', label: 'Help' },
];

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-[100dvh] flex-col bg-night text-paper">
      <PageThemeLayer />
      <TokyoNight />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-paper focus:px-4 focus:py-2 focus:text-night"
      >
        Skip to content
      </a>
      {SITE.announcementBanner && (
        <div className="bg-plum px-4 py-2 text-center text-sm font-medium text-gold">{SITE.announcementBanner}</div>
      )}
      <Header />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
    </div>
  );
}

/**
 * Full-page background in the current product's colour (see usePageTheme).
 * The hue glides the short way round the colour wheel between products.
 */
function PageThemeLayer() {
  const hue = usePageHue();
  const last = useRef(330);
  if (hue != null) {
    const step = ((((hue - last.current) % 360) + 540) % 360) - 180;
    last.current += step;
  }
  return (
    <div
      aria-hidden="true"
      className="page-theme"
      data-on={hue != null ? '' : undefined}
      style={{ '--page-hue': last.current } as CSSProperties}
    />
  );
}

function Header() {
  const [location] = useLocation();
  const { data: cart } = useCart();
  const count = cart?.totalQuantity ?? 0;
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => setOpen(false), [location]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-40 transition-[background-color,box-shadow] duration-300',
          scrolled || open
            ? 'bg-night/80 shadow-[0_1px_0_rgba(184,173,218,0.12)] backdrop-blur-xl'
            : 'bg-night/40 backdrop-blur-md',
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-5 md:h-[72px] md:px-12">
          <Link href="/" className="group flex items-center gap-3" aria-label={`${SITE.businessName} home`}>
            <img
              src={LOGO}
              alt=""
              className="h-9 w-9 object-contain transition-transform duration-500 group-hover:rotate-[-12deg] md:h-10 md:w-10"
            />
            <span className="whitespace-nowrap font-display text-xl">{SITE.businessName}</span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((item) => {
              const active = location === item.href || (item.href !== '/' && location.startsWith(item.href + '/'));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'whitespace-nowrap rounded-full px-2.5 py-2 font-medium transition-colors xl:px-4',
                    active ? 'bg-paper/10 text-paper' : 'text-haze hover:text-paper',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 md:gap-2">
            {account.enabled && <AccountLink points={account.customer?.points.available ?? null} />}
            <Link
              href="/cart"
              className="flex items-center gap-2 rounded-full py-2 pl-3 pr-2 font-bold transition-colors hover:bg-paper/10"
              aria-label={count ? `Cart, ${count} item${count === 1 ? '' : 's'}` : 'Cart'}
              data-testid="link-cart"
            >
              <ShoppingBag className="h-5 w-5 lg:hidden" aria-hidden="true" />
              <span className="hidden lg:inline">Cart</span>
              <span
                key={count}
                className={cn(
                  'grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[13px]',
                  count ? 'bump bg-sakura text-night' : 'bg-paper/10 text-haze',
                )}
              >
                {count}
              </span>
            </Link>
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-paper/10 lg:hidden"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? 'Close menu' : 'Open menu'}
            >
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-menu"
            aria-label="Main"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-30 overflow-y-auto bg-night/95 px-5 pb-10 pt-[120px] backdrop-blur-xl lg:hidden"
          >
            <ul className="flex flex-col gap-2">
              {[
                ...NAV,
                ...(account.enabled
                  ? [{ href: '/account', label: account.customer ? 'Your rewards' : 'Rewards' }]
                  : []),
                { href: '/cart', label: 'Cart' },
              ].map((item, i) => (
                <motion.li
                  key={item.href}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.05 + i * 0.05 }}
                >
                  <Link
                    href={item.href}
                    className="block rounded-2xl px-4 py-4 font-display text-[28px] transition-colors hover:bg-plum"
                  >
                    {item.label}
                  </Link>
                </motion.li>
              ))}
            </ul>
            <p className="mt-8 px-4 text-haze">
              Questions?{' '}
              <a className="text-aqua underline-offset-4 hover:underline" href={`mailto:${SITE.supportEmail}`}>
                {SITE.supportEmail}
              </a>
            </p>
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  );
}

/** Rewards / account link: "Sign in" when signed out, the points balance when signed in. */
function AccountLink({ points }: { points: number | null }) {
  const signedIn = points !== null;
  return (
    <Link
      href="/account"
      className="grid h-11 min-w-11 place-items-center rounded-full font-bold transition-colors hover:bg-paper/10 sm:flex sm:items-center sm:gap-2 sm:px-3"
      aria-label={signedIn ? `Your rewards, ${points} points` : 'Sign in for rewards'}
      data-testid="link-account"
    >
      <UserRound className="h-5 w-5 lg:hidden" aria-hidden="true" />
      <span className="hidden lg:inline">{signedIn ? 'Rewards' : 'Sign in'}</span>
      {signedIn && (
        <span className="hidden h-6 min-w-6 place-items-center rounded-full bg-gold px-1.5 text-[13px] text-night sm:grid">
          {points.toLocaleString()}
        </span>
      )}
    </Link>
  );
}

function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-paper/10 bg-[#0d0822]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sakura/60 to-transparent" />
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 pb-10 pt-16 md:grid-cols-[1.4fr_1fr_1fr] md:px-12">
        <div>
          <Link href="/" className="flex items-center gap-3">
            <img src={LOGO} alt="" className="h-11 w-11 object-contain" />
            <span className="font-display text-2xl">{SITE.businessName}</span>
          </Link>
          <p className="mt-4 max-w-sm text-haze">{SITE.tagline}</p>
          <a
            href={`mailto:${SITE.supportEmail}`}
            className="mt-4 inline-block break-all text-aqua underline-offset-4 hover:underline"
          >
            {SITE.supportEmail}
          </a>
        </div>
        <FooterColumn
          title="Shop"
          links={[
            ['/category/lifting-straps', 'Lifting Straps'],
            ['/category/wrist-wraps', 'Wrist Wraps'],
            ['/category/elbow-wraps', 'Elbow Wraps'],
            ['/products', 'All designs'],
            ['/cart', 'Cart'],
          ]}
        />
        <FooterColumn
          title="Help"
          links={[
            ['/support', 'Contact us'],
            ['/pages/faq', 'FAQ'],
            ['/pages/shipping-policy', 'Shipping'],
            ['/pages/return-policy', 'Returns'],
          ]}
        />
      </div>

      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 border-t border-paper/10 px-5 py-6 text-sm text-haze md:flex-row md:items-center md:justify-between md:px-12">
        <p>
          © {year} {SITE.businessName}. Checkout is handled securely by Shopify.
        </p>
        <div className="flex gap-6">
          <Link href="/pages/privacy" className="hover:text-paper">
            Privacy
          </Link>
          <Link href="/pages/terms" className="hover:text-paper">
            Terms
          </Link>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="font-display text-lg">{title}</h2>
      <ul className="mt-4 space-y-3">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-haze transition-colors hover:text-paper">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
