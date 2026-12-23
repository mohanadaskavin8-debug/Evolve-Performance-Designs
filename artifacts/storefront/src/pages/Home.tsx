import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'wouter';
import { ShieldCheck, Sparkles, Ruler, Truck } from 'lucide-react';
import {
  useListFeaturedShopProducts,
  getListFeaturedShopProductsQueryKey,
  type ShopProduct,
} from '@workspace/api-client-react';
import { ACCENT_STYLES, getCategory, type CategoryDef, type CategorySlug } from '@/lib/categories';
import {
  fromPrice,
  joinList,
  moneyShort,
  photoAspect,
  photoFor,
  pickProduct,
  productsInCategory,
  sizesOffered,
  useAllProducts,
} from '@/lib/shop';
import { useImageTint } from '@/lib/tint';
import { getProductImage } from '@/lib/utils';
import { SITE } from '@/content/site';
import { ProductCard, ProductCardSkeleton } from '@/components/ProductCard';
import { shopifySized } from '@/components/ProductPhoto';
import { KanjiMark } from '@/components/KanjiMark';
import { RisingText } from '@/components/RisingText';
import { ShopUnavailable } from '@/components/ShopUnavailable';

/**
 * Photo shapes (width ÷ height). Every product has a tall "rolled up" photo
 * (4:5) and a wide "laid flat" one (16:9). `photoFor` picks whichever fits a
 * frame best, and frames then take that photo's exact shape.
 */
const WIDE = 16 / 9;
const TALL = 4 / 5;

export default function Home() {
  const { data, isLoading, isError } = useAllProducts();
  const products = data?.products ?? [];
  const straps = productsInCategory(products, 'lifting-straps');
  const wraps = productsInCategory(products, 'wrist-wraps');
  const elbows = productsInCategory(products, 'elbow-straps');

  return (
    <div className="overflow-hidden">
      <Hero elbows={elbows} wraps={wraps} loading={isLoading} />

      {isError ? (
        <div className="px-5 md:px-12">
          <ShopUnavailable />
        </div>
      ) : (
        <div className="space-y-3">
          <MarqueeRow products={elbows} shape="tall" loading={isLoading} />
          <MarqueeRow products={straps} shape="wide" reverse loading={isLoading} />
          <MarqueeRow products={wraps} shape="tall" loading={isLoading} />
        </div>
      )}

      <Perks sizes={sizesOffered(products)} />

      <section className="mx-auto max-w-[1440px] px-5 pt-20 md:px-12 md:pt-24">
        <h2 className="section-title">Pick your gear</h2>
        <p className="mt-2 max-w-2xl text-haze">
          Straps lock your grip on pulls. Wraps keep your wrists stacked on presses. Elbow straps keep your elbows snug
          when the weight gets heavy.
        </p>
        <div className="mt-9 grid gap-5 lg:grid-cols-3 lg:gap-6">
          {(
            [
              ['lifting-straps', straps, SITE.home.strapsPanel],
              ['wrist-wraps', wraps, SITE.home.wrapsPanel],
              ['elbow-straps', elbows, SITE.home.elbowPanel],
            ] as const
          ).map(([slug, list, handle]) => (
            <CategorySign
              key={slug}
              category={getCategory(slug)!}
              products={list}
              art={pickProduct(list, handle)}
              loading={isLoading}
            />
          ))}
        </div>
      </section>

      <NewestDesigns total={products.length} />
    </div>
  );
}

/* ── Hero ─────────────────────────────────────────────────────────────────── */

function Hero({ elbows, wraps, loading }: { elbows: ShopProduct[]; wraps: ShopProduct[]; loading: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  useParallax(stageRef);

  return (
    <section className="relative isolate mx-auto max-w-[1440px] px-5 pb-16 pt-8 text-center md:px-12 md:pb-24 md:pt-10">
      {/* Spotlight behind the boxes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(520px 380px at 50% 30%, rgba(255,79,163,0.30), transparent 70%), radial-gradient(380px 300px at 30% 36%, rgba(255,178,62,0.16), transparent 70%), radial-gradient(380px 300px at 70% 36%, rgba(63,230,224,0.14), transparent 70%)',
        }}
      />

      {/* Two floating boxes, one per category. The right one sits a little lower. */}
      <div
        ref={stageRef}
        className="relative mx-auto flex max-w-[600px] items-start justify-center gap-5 [perspective:1200px] md:gap-12"
      >
        <FloatBox
          slug="elbow-straps"
          product={pickProduct(elbows, SITE.home.heroElbow)}
          loading={loading}
          tilt={-6}
          delay={0.15}
          bobDelay={0}
          depth={20}
        />
        <FloatBox
          slug="wrist-wraps"
          product={pickProduct(wraps, SITE.home.heroWrist)}
          loading={loading}
          tilt={6}
          delay={0.35}
          bobDelay={-3.4}
          depth={32}
          className="mt-8 md:mt-12"
        />
      </div>

      <h1
        className="mt-6 font-display text-[clamp(64px,15vw,150px)] leading-[0.95] md:mt-8"
        style={{ textShadow: '0 0 50px rgba(255,79,163,0.5)' }}
      >
        <RisingText lines={['Szn 1.0']} stagger={70} startDelay={450} />
      </h1>
      <p
        className="fade-in mt-3 font-display text-[clamp(17px,2.4vw,30px)] text-haze md:mt-4"
        style={{ animationDelay: '1.1s' }}
      >
        One-time Limited Edition Drop
      </p>
      <div className="fade-in mt-8 flex flex-wrap justify-center gap-3.5" style={{ animationDelay: '1.3s' }}>
        <Link href="/products" className="btn btn-primary">
          Shop the drop
        </Link>
        <Link href="/category/lifting-straps" className="btn btn-ghost">
          Lifting straps
        </Link>
      </div>

      <div className="absolute right-6 top-10 hidden w-[56px] text-sakura/70 lg:block" aria-hidden="true">
        <KanjiMark className="h-auto w-full" strokeWidth={30} />
      </div>
    </section>
  );
}

/**
 * A photo box that floats gently up and down, glows in the photo's own colour
 * and catches a sweep of light now and then. It opens the category. The box
 * takes the photo's exact shape, so nothing is cut off.
 */
function FloatBox({
  slug,
  product,
  loading,
  tilt,
  delay,
  bobDelay,
  depth,
  className = '',
}: {
  slug: CategorySlug;
  product: ShopProduct | undefined;
  loading: boolean;
  /** Resting angle in degrees. */
  tilt: number;
  /** Seconds before the box flies in. */
  delay: number;
  /** Offsets the floating so the two boxes don't move in step. */
  bobDelay: number;
  /** How far the box drifts with the mouse. */
  depth: number;
  className?: string;
}) {
  const category = getCategory(slug)!;
  const photo = product ? photoFor(product, TALL) : null;
  const aspect = product ? photoAspect(product, photo, TALL) : TALL;
  const tint = useImageTint(photo) ?? `rgb(${ACCENT_STYLES[category.accent].rgb})`;
  const motion = { '--tilt': `${tilt}deg`, animationDelay: `${bobDelay}s` } as CSSProperties;

  return (
    // Outer: flies in. Middle: follows the mouse. Inner: floats.
    <div className={`cine-in relative w-[44%] max-w-[230px] ${className}`} style={{ animationDelay: `${delay}s` }}>
      <div data-depth={depth} className="transition-transform duration-200 ease-out will-change-transform">
        <div className="float-bob" style={motion}>
          {product && photo ? (
            <Link href={`/category/${slug}`} className="group relative block" data-testid={`float-${slug}`}>
              <span
                className="sheen relative block overflow-hidden rounded-[20px] bg-plum md:rounded-[24px]"
                style={{
                  aspectRatio: aspect,
                  boxShadow: `0 0 0 2px ${tint}, 0 26px 80px -8px color-mix(in srgb, ${tint} 55%, transparent)`,
                }}
              >
                <img
                  src={shopifySized(photo, 600)}
                  alt={product.title}
                  fetchPriority="high"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                />
              </span>
              <span
                className={`absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-bold shadow-[0_8px_24px_rgba(0,0,0,0.4)] md:px-4 md:py-2 md:text-[15px] ${ACCENT_STYLES[category.accent].chip}`}
              >
                {category.name} →
              </span>
            </Link>
          ) : (
            <div
              className={`rounded-[20px] md:rounded-[24px] ${loading ? 'skeleton' : 'bg-plum'}`}
              style={{ aspectRatio: TALL }}
            />
          )}
        </div>
      </div>
      {/* Coloured light on the "floor", shrinking as the box rises */}
      <div
        aria-hidden="true"
        className="float-shadow mx-auto mt-9 h-5 w-[80%] rounded-[50%] blur-xl"
        style={{ background: tint, animationDelay: `${bobDelay}s` }}
      />
    </div>
  );
}

/** Cards drift with the mouse (desktop only, off for reduced motion). */
function useParallax(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || reduced) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const x = e.clientX / window.innerWidth - 0.5;
        const y = e.clientY / window.innerHeight - 0.5;
        root.querySelectorAll<HTMLElement>('[data-depth]').forEach((el) => {
          const d = Number(el.dataset.depth);
          el.style.transform = `translate(${x * d}px, ${y * d}px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg)`;
        });
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, [ref]);
}

/* ── Marquee rows ─────────────────────────────────────────────────────────── */

function MarqueeRow({
  products,
  shape,
  reverse = false,
  loading,
}: {
  products: ShopProduct[];
  shape: 'wide' | 'tall';
  reverse?: boolean;
  loading: boolean;
}) {
  // Every tile has the same height and takes its photo's own shape, so no photo is cut off.
  const tile = shape === 'wide' ? 'h-[135px] md:h-[180px]' : 'h-[200px] md:h-[260px]';
  const frameAspect = shape === 'wide' ? WIDE : TALL;
  if (loading) {
    return (
      <div className="flex gap-4 overflow-hidden px-5">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={`skeleton flex-none rounded-[20px] ${tile}`} style={{ aspectRatio: frameAspect }} />
        ))}
      </div>
    );
  }
  if (products.length === 0) return null;
  // Repeat short lists so the row is always wider than the screen, then double it for a seamless loop.
  const base = products.length < 8 ? [...products, ...products, ...products] : products;
  const items = [...base, ...base];
  const speed = Math.max(30, base.length * 4.5);
  return (
    <div className="marquee py-1.5">
      <div
        className="flex w-max gap-4 animate-marquee"
        style={
          { '--marquee-duration': `${speed}s`, animationDirection: reverse ? 'reverse' : 'normal' } as CSSProperties
        }
      >
        {items.map((p, i) => {
          const duplicate = i >= base.length;
          const photo = photoFor(p, frameAspect);
          return (
            <Link
              key={`${p.id}-${i}`}
              href={`/products/${p.handle}`}
              className={`group relative flex-none overflow-hidden rounded-[20px] bg-plum ${tile}`}
              style={{ aspectRatio: photoAspect(p, photo, frameAspect) }}
              tabIndex={duplicate ? -1 : undefined}
              aria-hidden={duplicate ? true : undefined}
            >
              <img
                src={shopifySized(getProductImage(p.handle, photo), 600)}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
              />
              <span className="absolute bottom-2.5 left-2.5 max-w-[calc(100%-20px)] truncate rounded-full bg-night/80 px-3 py-1 text-[13px] font-bold backdrop-blur-md md:text-sm">
                {p.title}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/* ── Perks ────────────────────────────────────────────────────────────────── */

function Perks({ sizes }: { sizes: string[] }) {
  const perks = [
    {
      icon: Sparkles,
      title: 'Original art',
      text: 'Anime- and movie-inspired designs you won’t see on anyone else’s bar.',
    },
    {
      icon: Ruler,
      title: 'Your size',
      text:
        sizes.length > 1 ? `Every design comes in ${joinList(sizes)}.` : 'Pick the size that fits you on each design.',
    },
    SITE.freeShippingThresholdCents
      ? {
          icon: Truck,
          title: `Free shipping over ${moneyShort(SITE.freeShippingThresholdCents)}`,
          text: 'We ship worldwide. Rates for smaller orders are shown at checkout.',
        }
      : { icon: Truck, title: 'Ships worldwide', text: 'Shipping options and rates are shown at checkout.' },
    {
      icon: ShieldCheck,
      title: 'Secure checkout',
      text: 'Payment is handled by Shopify, so your card details never touch our site.',
    },
  ];
  return (
    <section className="mx-auto max-w-[1440px] px-5 pt-16 md:px-12 md:pt-20">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {perks.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="rounded-3xl bg-plum/60 p-6 ring-1 ring-paper/5">
            <Icon className={`h-7 w-7 ${i % 2 ? 'text-sakura' : 'text-aqua'}`} aria-hidden="true" />
            <h3 className="mt-4 text-lg">{title}</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-haze">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── Category signboards ──────────────────────────────────────────────────── */

function CategorySign({
  category,
  products,
  art,
  loading,
}: {
  category: CategoryDef;
  products: ShopProduct[];
  art: ShopProduct | undefined;
  loading: boolean;
}) {
  const accent = ACCENT_STYLES[category.accent];
  const count = products.length;
  const price = fromPrice(products);
  // The wide "laid flat" shot, in a box of exactly its shape.
  const photo = art ? photoFor(art, WIDE) : null;
  const aspect = art ? photoAspect(art, photo, WIDE) : WIDE;
  // Phones: photo above the text. Tablets: side by side. Desktops: three columns, photo on top.
  return (
    <Link
      href={`/category/${category.slug}`}
      data-testid={`sign-${category.slug}`}
      className="accent-ring flicker-on-hover group flex flex-col overflow-hidden rounded-[28px] bg-plum/60 md:flex-row lg:flex-col"
      style={{ '--accent': `rgb(${accent.rgb})` } as CSSProperties}
    >
      <div
        className={`relative w-full shrink-0 overflow-hidden md:w-[55%] lg:w-full ${!art && loading ? 'skeleton' : 'bg-plum'}`}
        style={{ aspectRatio: aspect }}
      >
        {art && photo && (
          <img
            src={shopifySized(getProductImage(art.handle, photo), 900)}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col justify-center p-6 md:p-8 lg:p-7">
        <h3 className="text-[30px] leading-tight md:text-4xl">{category.name}</h3>
        <p className="mt-2 text-haze">{category.tagline}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {count > 0 && <span className="chip">{count} designs</span>}
          {price && <span className={`chip ${accent.chip}`}>From {price}</span>}
        </div>
      </div>
    </Link>
  );
}

/* ── Newest designs ───────────────────────────────────────────────────────── */

function NewestDesigns({ total }: { total: number }) {
  // "featured" tag in Shopify, else the four newest products.
  const { data, isLoading, isError } = useListFeaturedShopProducts({
    query: { staleTime: 60_000, queryKey: getListFeaturedShopProductsQueryKey() },
  });
  const products = (data ?? []).slice(0, 4);
  if (isError) return null;
  return (
    <section className="mx-auto max-w-[1440px] px-5 pt-20 md:px-12 md:pt-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="section-title">Newest designs</h2>
        <Link href="/products" className="font-bold text-aqua underline-offset-4 hover:underline">
          {total ? `See all ${total} designs` : 'See all designs'}
        </Link>
      </div>
      <div className="mt-9 grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)
          : products.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </section>
  );
}
