import { useState, type CSSProperties } from 'react';
import { Link } from 'wouter';
import type { ShopProduct } from '@workspace/api-client-react';
import { SITE } from '@/content/site';
import { priceLabel } from '@/lib/shop';
import { percentLabel, salePrice, useSale } from '@/lib/sale';
import { INTRO_MS, introWillPlay } from '@/components/SiteIntro';
import { cn } from '@/lib/utils';

/**
 * A gold price tag (like the 🏷️ emoji) in the corner of product photos during
 * a sale. The owner asked for the symbol instead of the words on the cards;
 * product pages still say ON SALE. Screen readers hear "On sale".
 */
export function SaleTagIcon({ className }: { className?: string }) {
  return (
    <span
      className={cn('pointer-events-none inline-block', className)}
      role="img"
      aria-label="On sale"
      data-testid="tag-on-sale"
    >
      <svg
        viewBox="0 0 48 48"
        className="h-9 w-9 md:h-11 md:w-11"
        aria-hidden="true"
        style={{ filter: 'drop-shadow(0 3px 5px rgba(0,0,0,0.65)) drop-shadow(0 0 10px rgba(255,178,62,0.45))' }}
      >
        {/* Drawn pointing left, then turned so the point and string face up-left */}
        <g transform="translate(24 24) rotate(45) translate(-18 -11)">
          <path d="M10 11 C 3 11, -2 5, -4 1" fill="none" stroke="#fff1d6" strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M1 11 L10 2 H35 V20 H10 Z"
            fill="#ffb23e"
            stroke="#5c3700"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M13 6.5 H32" stroke="#ffe0a3" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
          <circle cx="9.5" cy="11" r="2.6" fill="#0b0a0e" stroke="#5c3700" strokeWidth="1.2" />
        </g>
      </svg>
    </span>
  );
}

/** A product's price: the sale price in gold with the old price struck through during a sale. */
export function CardPrice({ product }: { product: ShopProduct }) {
  const sale = useSale();
  if (!sale.active) return <span className="whitespace-nowrap font-bold text-gold">{priceLabel(product)}</span>;
  const now = {
    priceMinInCents: salePrice(product.priceMinInCents, sale),
    priceMaxInCents: salePrice(product.priceMaxInCents, sale),
  };
  return (
    <span className="flex items-baseline gap-2 whitespace-nowrap">
      <span className="font-bold text-gold">{priceLabel(now)}</span>
      <s className="text-sm text-haze">
        <span className="sr-only">Was </span>
        {priceLabel(product)}
      </s>
    </span>
  );
}

/**
 * The sale ticker across the top of every page while a sale is on, in the
 * same brush letters and pink-to-purple paint as "SEASON 1". It scrolls
 * slowly (pauses on hover; still for reduced-motion users) and opens all designs.
 */
export function SaleBar() {
  const sale = useSale();
  if (!sale.active) return null;
  const items = [
    SITE.sale.headline,
    `${percentLabel(sale)} OFF EVERYTHING`,
    ...(SITE.announcementBanner ? [SITE.announcementBanner.toUpperCase()] : []),
  ];
  // Each half of the track repeats the messages so it is wider than any screen;
  // the two halves make the -50% scroll loop seamlessly.
  const half = (key: string) => (
    <div key={key} className="flex shrink-0 items-center">
      {[0, 1, 2].flatMap((rep) =>
        items.map((text, i) => (
          <span key={`${rep}-${i}`} className="flex items-center whitespace-nowrap">
            <span className="px-5 md:px-7">{text}</span>
            <span className="text-paper" style={{ textShadow: '0 0 10px rgba(255,255,255,0.8)' }}>
              ✦
            </span>
          </span>
        )),
      )}
    </div>
  );
  return (
    <Link
      href="/products"
      className="marquee block text-night"
      style={{ background: 'linear-gradient(90deg, #ff2e93, #d43ae2 45%, #9440fb 75%, #3d8bff)' }}
      data-testid="bar-sale"
    >
      <span className="sr-only">
        {SITE.sale.headline}: {percentLabel(sale)} off everything. {SITE.announcementBanner}
      </span>
      <div
        aria-hidden="true"
        className="animate-marquee flex w-max py-2 font-paint text-[15px] leading-none tracking-wide md:text-[17px]"
        style={{ '--marquee-duration': '60s' } as CSSProperties}
      >
        {half('a')}
        {half('b')}
      </div>
    </Link>
  );
}

/** Points of a slightly uneven starburst, like a hand-cut price sticker. */
const BURST = Array.from({ length: 32 }, (_, i) => {
  const r = i % 2 === 0 ? 97 - ((i * 7) % 5) : 80 + ((i * 3) % 4);
  const a = (i / 32) * Math.PI * 2 - Math.PI / 2;
  return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');

/** Milliseconds until the logo intro (if it is playing on this page load) is gone. */
function introTimeLeft(): number {
  return introWillPlay() ? Math.max(0, INTRO_MS - performance.now()) : 0;
}

/**
 * A gold "20% OFF" starburst sticker that slaps onto the "SEASON 1" piece
 * once the page has painted in. Sized in em, so it scales with the title.
 */
export function SaleSticker({ className }: { className?: string }) {
  const sale = useSale();
  const [delay] = useState(() => (introTimeLeft() + 1500) / 1000);
  if (!sale.active) return null;
  return (
    <span
      aria-hidden="true"
      className={cn('sale-sticker pointer-events-none absolute z-10 block', className)}
      style={{ '--sticker-delay': `${delay}s` } as CSSProperties}
      data-testid="sticker-sale"
    >
      <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
        <polygon
          points={BURST}
          fill="#ffb23e"
          stroke="#0b0a0e"
          strokeWidth="6"
          strokeLinejoin="round"
          style={{ filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.55)) drop-shadow(0 0 22px rgba(255,178,62,0.45))' }}
        />
        <g fill="#0b0a0e" fontFamily="Knewave, sans-serif" textAnchor="middle">
          <text x="100" y="66" fontSize="21" letterSpacing="1">
            DEBUT SALE
          </text>
          <text x="100" y="132" fontSize="66">
            {percentLabel(sale)}
          </text>
          <text x="100" y="164" fontSize="30" letterSpacing="2">
            OFF
          </text>
        </g>
      </svg>
    </span>
  );
}
