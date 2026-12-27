import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'wouter';
import {
  useListFeaturedShopProducts,
  getListFeaturedShopProductsQueryKey,
  type ShopProduct,
} from '@workspace/api-client-react';
import { ACCENT_STYLES, getCategory, type CategoryDef, type CategorySlug } from '@/lib/categories';
import {
  fromPrice,
  photoAspect,
  photoFor,
  pickProduct,
  pickShowcase,
  productsInCategory,
  useAllProducts,
} from '@/lib/shop';
import { useImageTint } from '@/lib/tint';
import { getProductImage } from '@/lib/utils';
import { SITE } from '@/content/site';
import { useSale } from '@/lib/sale';
import { SaleSticker } from '@/components/Sale';
import { ProductCard, ProductCardSkeleton } from '@/components/ProductCard';
import { shopifySized } from '@/components/ProductPhoto';
import { KanjiMark } from '@/components/KanjiMark';
import { RisingText } from '@/components/RisingText';
import { SprayLine } from '@/components/SprayLine';
import { ShopUnavailable } from '@/components/ShopUnavailable';

/**
 * Photo shapes (width ÷ height). Every product has a tall "rolled up" photo
 * (4:5) and a wide "laid flat" one (16:9). `photoFor` picks whichever fits a
 * frame best, and frames then take that photo's exact shape.
 */
const WIDE = 16 / 9;
const TALL = 4 / 5;

/** "SEASON 1" letters fade from hot pink to purple, with a blue 1, as on the mailer bags. */
const TITLE_COLOURS = ['#ff2e93', '#fb31ae', '#ee35c9', '#d43ae2', '#b33df2', '#9440fb', '#3d8bff'];
const titleLetter = (i: number) => ({
  color: TITLE_COLOURS[Math.min(i, TITLE_COLOURS.length - 1)],
  textShadow: `0 0 34px ${TITLE_COLOURS[Math.min(i, TITLE_COLOURS.length - 1)]}66`,
});

export default function Home() {
  const { data, isLoading, isError } = useAllProducts();
  const products = data?.products ?? [];
  const straps = productsInCategory(products, 'lifting-straps');
  const wraps = productsInCategory(products, 'wrist-wraps');
  const elbows = productsInCategory(products, 'elbow-wraps');

  return (
    <div className="overflow-hidden">
      <Hero elbows={elbows} wraps={wraps} loading={isLoading} />

      {isError ? (
        <div className="px-5 md:px-12">
          <ShopUnavailable />
        </div>
      ) : (
        <MarqueeRow products={mix(elbows, wraps, straps)} loading={isLoading} />
      )}

      <section className="mx-auto max-w-[1440px] px-5 pt-20 md:px-12 md:pt-24">
        <h2 className="section-title relative isolate w-fit">
          Pick your gear
          <SprayLine
            color="#ff2e93"
            seed={11}
            className="absolute -bottom-[0.32em] -left-[0.2em] -z-10 h-[0.6em] w-[108%]"
          />
        </h2>
        <p className="mt-2 max-w-2xl text-haze">
          Straps lock your grip on pulls. Wraps keep your wrists stacked on presses. Elbow wraps keep your elbows snug
          when the weight gets heavy.
        </p>
        <div className="mt-9 grid gap-5 lg:grid-cols-3 lg:gap-6">
          {(
            [
              ['lifting-straps', straps, SITE.home.strapsPanel],
              ['wrist-wraps', wraps, SITE.home.wrapsPanel],
              ['elbow-wraps', elbows, SITE.home.elbowPanel],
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
    <section className="relative isolate mx-auto max-w-[1440px] px-5 pb-16 pt-8 text-center md:px-12 md:pb-24 md:pt-6">
      {/* Spotlight behind the boxes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(720px 500px at 50% 30%, rgba(255,46,147,0.26), transparent 70%), radial-gradient(480px 380px at 30% 36%, rgba(255,140,40,0.14), transparent 70%), radial-gradient(480px 380px at 70% 36%, rgba(61,139,255,0.14), transparent 70%)',
        }}
      />

      {/* Two floating boxes, one per category. The right one sits a little lower
          (on phones they overlap a little, like a fanned pair of cards). */}
      <div
        ref={stageRef}
        className="relative mx-auto flex max-w-[1000px] items-start justify-center [perspective:1400px] md:gap-20"
      >
        <FloatBox
          slug="elbow-wraps"
          product={pickShowcase(elbows, SITE.home.heroElbow)}
          loading={loading}
          tilt={-6}
          delay={0.15}
          bobDelay={0}
          depth={20}
          className="z-10 md:z-auto"
        />
        <FloatBox
          slug="wrist-wraps"
          product={pickShowcase(wraps, SITE.home.heroWrist)}
          loading={loading}
          tilt={6}
          delay={0.35}
          bobDelay={-3.4}
          depth={32}
          className="-ml-[4%] mt-10 md:ml-0 md:mt-10"
        />
      </div>

      <h1 className="relative isolate mx-auto mt-7 w-fit -rotate-3 font-paint text-[clamp(68px,13vw,148px)] uppercase leading-[1] md:-mt-3">
        <RisingText lines={['Season 1']} stagger={70} startDelay={450} charStyle={titleLetter} />
        <SprayLine
          color="#ff6a1a"
          when="load"
          delay={1.2}
          seed={7}
          drips={4}
          className="absolute -bottom-[0.3em] left-[4%] -z-10 h-[0.5em] w-[94%]"
        />
        {/* During a sale, a "20% OFF" sticker slapped on the piece */}
        <SaleSticker className="-right-[0.25em] -top-[0.85em] h-[1.05em] w-[1.05em] md:-right-[1.05em] md:-top-[0.02em] md:h-[1.1em] md:w-[1.1em]" />
      </h1>
      <p
        className="fade-in mt-8 font-display text-[clamp(17px,2.4vw,30px)] text-paper/85 md:mt-10"
        style={{ animationDelay: '1.1s', textShadow: '0 2px 18px rgba(0,0,0,0.9)' }}
      >
        One-time Limited Edition Drop
      </p>
      <div className="fade-in mt-8 flex flex-wrap justify-center gap-3.5" style={{ animationDelay: '1.3s' }}>
        <Link href="/products" className="btn btn-primary">
          Shop the drop
        </Link>
        <Link href="/category/lifting-straps" className="btn btn-ghost">
          Lifting Straps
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
 * and catches a sweep of light now and then. It is labelled with its category
 * ("ELBOW WRAPS", "WRIST WRAPS") and its SHOP NOW button opens that category.
 * The box takes the photo's exact shape, so nothing is cut off.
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
    <div
      className={`cine-in relative w-[52%] shrink-0 md:w-[47%] md:max-w-[min(420px,46vh)] ${className}`}
      style={{ animationDelay: `${delay}s` }}
    >
      <div data-depth={depth} className="transition-transform duration-200 ease-out will-change-transform">
        <div className="float-bob" style={motion}>
          {product && photo ? (
            <Link
              href={`/category/${slug}`}
              className="group relative block"
              data-testid={`float-${slug}`}
              aria-label={`Shop ${category.name}`}
            >
              <span
                className="sheen @container relative block overflow-hidden rounded-[20px] bg-plum md:rounded-[24px]"
                style={{
                  aspectRatio: aspect,
                  boxShadow: `0 0 0 2px ${tint}, 0 26px 80px -8px color-mix(in srgb, ${tint} 55%, transparent)`,
                }}
              >
                <img
                  src={shopifySized(photo, 800)}
                  alt={product.title}
                  fetchPriority="high"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                />
                {/* Category name across the top of the photo in bold comic letters with a thick
                    black outline, sized to the box (cqw = 1% of the box width) so it is just as big
                    on phones. Two stacked copies: the black outline behind, the colour on top, so the
                    outline never eats into the letters in any browser. */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 grid justify-items-center whitespace-nowrap px-1 pt-[6cqw] font-label text-[18cqw] uppercase leading-none tracking-[0.02em] [filter:drop-shadow(1.5px_0_0_#fff)_drop-shadow(-1.5px_0_0_#fff)_drop-shadow(0_1.5px_0_#fff)_drop-shadow(0_-1.5px_0_#fff)_drop-shadow(0_6px_10px_rgba(0,0,0,0.6))]"
                >
                  <span
                    className="[grid-area:1/1] text-night [-webkit-text-stroke:0.16em_#0b0a0e]"
                    style={{ textShadow: '0.05em 0.07em 0 #0b0a0e' }}
                  >
                    {category.name}
                  </span>
                  <span className="[grid-area:1/1]" style={{ color: `rgb(${ACCENT_STYLES[category.accent].rgb})` }}>
                    {category.name}
                  </span>
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-5 py-2 font-paint text-[17px] leading-none tracking-wide shadow-[0_10px_30px_rgba(0,0,0,0.5)] transition-transform duration-200 group-hover:scale-110 md:-bottom-6 md:px-8 md:py-3.5 md:text-[24px] ${ACCENT_STYLES[category.accent].chip}`}
              >
                SHOP NOW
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
        className="float-shadow mx-auto mt-8 h-5 w-[80%] rounded-[50%] blur-xl"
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

/* ── Scrolling row ────────────────────────────────────────────────────────── */

/** One from each list in turn, so the row mixes the three kinds of gear. */
function mix<T>(...lists: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) {
    for (const list of lists) if (list[i]) out.push(list[i]!);
  }
  return out;
}

/** A single slow row of every design, all in the same tall tile shape. Pauses on hover. */
function MarqueeRow({ products, loading }: { products: ShopProduct[]; loading: boolean }) {
  const tile = 'h-[200px] md:h-[250px]';
  if (loading) {
    return (
      <div className="flex gap-4 overflow-hidden px-5">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={`skeleton flex-none rounded-[20px] ${tile}`} style={{ aspectRatio: TALL }} />
        ))}
      </div>
    );
  }
  if (products.length === 0) return null;
  // Repeat short lists so the row is always wider than the screen, then double it for a seamless loop.
  const base = products.length < 8 ? [...products, ...products, ...products] : products;
  const items = [...base, ...base];
  const speed = Math.max(40, base.length * 6.5);
  return (
    <div className="marquee py-1.5">
      <div className="flex w-max gap-4 animate-marquee" style={{ '--marquee-duration': `${speed}s` } as CSSProperties}>
        {items.map((p, i) => {
          const duplicate = i >= base.length;
          const photo = photoFor(p, TALL);
          return (
            <Link
              key={`${p.id}-${i}`}
              href={`/products/${p.handle}`}
              className={`group relative flex-none overflow-hidden rounded-[20px] bg-plum ${tile}`}
              style={{ aspectRatio: photoAspect(p, photo, TALL) }}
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
  const price = fromPrice(products, useSale());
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
        <h2 className="section-title relative isolate w-fit">
          Newest designs
          <SprayLine
            color="#3d8bff"
            seed={23}
            className="absolute -bottom-[0.32em] -left-[0.2em] -z-10 h-[0.6em] w-[108%]"
          />
        </h2>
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
