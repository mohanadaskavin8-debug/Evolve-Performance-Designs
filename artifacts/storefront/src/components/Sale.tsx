import { useState, type CSSProperties } from 'react';
import { Link } from 'wouter';
import type { ShopProduct } from '@workspace/api-client-react';
import { SITE } from '@/content/site';
import { priceLabel } from '@/lib/shop';
import { percentLabel, salePrice, useSale } from '@/lib/sale';
import { INTRO_MS, introWillPlay } from '@/components/SiteIntro';
import { cn } from '@/lib/utils';

const GOLD_GLOW = '0 0 14px rgba(255,178,62,0.55), 0 2px 6px rgba(0,0,0,0.6)';

/** "ON SALE" in bold gold brush letters, like a sticker slapped on the photo. */
export function OnSaleTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'pointer-events-none inline-block rotate-[4deg] rounded-lg bg-night/85 px-2.5 py-1.5 font-paint text-[16px] uppercase leading-none tracking-wide text-gold shadow-[0_6px_20px_rgba(0,0,0,0.45)] ring-1 ring-gold/50 backdrop-blur-sm md:px-3.5 md:py-2 md:text-[22px]',
        className,
      )}
      style={{ textShadow: GOLD_GLOW }}
      data-testid="tag-on-sale"
    >
      {SITE.sale.badge}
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
