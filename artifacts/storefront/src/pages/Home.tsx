import { useEffect, useRef, useState, type CSSProperties } from 'react';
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
  showcaseLoop,
  productsInCategory,
  useAllProducts,
} from '@/lib/shop';
import { getProductImage } from '@/lib/utils';
import { SITE } from '@/content/site';
import { useSale } from '@/lib/sale';
import { ProductCard, ProductCardSkeleton } from '@/components/ProductCard';
import { shopifySized } from '@/components/ProductPhoto';
import { BrushLabel, SeasonOneTitle, hasBrushLabel } from '@/components/BrushLettering';
import { SprayLine } from '@/components/SprayLine';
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
            'radial-gradient(720px 500px at 50% 30%, rgba(255,46,147,0.26), transparent 70%), radial-gradient(480px 380px at 30% 36%, rgba(220,220,235,0.1), transparent 70%), radial-gradient(480px 380px at 70% 36%, rgba(224,56,79,0.16), transparent 70%)',
        }}
      />

      {/* Two floating boxes, one per category, lined up side by side and floating in step */}
      <div ref={stageRef} className="relative mx-auto flex max-w-[1000px] items-start justify-center gap-4 md:gap-16">
        <FloatBox
          slug="elbow-wraps"
          products={showcaseLoop(elbows, SITE.home.heroElbow)}
          colour={SITE.home.heroElbowColour}
          loading={loading}
          delay={0.15}
        />
        <FloatBox
          slug="wrist-wraps"
          products={showcaseLoop(wraps, SITE.home.heroWrist)}
          colour={SITE.home.heroWristColour}
          loading={loading}
          delay={0.35}
        />
      </div>

      <h1 className="relative isolate mx-auto mt-9 w-fit px-[0.15em] py-[0.08em] text-[clamp(56px,9vw,112px)] leading-none md:mt-10">
        {/* Lettering traced from the owner's concept */}
        <span className="sr-only">Season 1</span>
        <SeasonOneTitle className="block" />
        <SpeedStreaks className="-left-[0.9em] text-[#ff2e93]" />
        <SpeedStreaks className="-right-[0.9em] -scale-x-100 text-[#d43ae2]" />
        <SprayLine
          color="#ff6a1a"
          when="load"
          delay={1.2}
          seed={7}
          drips={4}
          className="absolute -bottom-[0.22em] left-[6%] -z-10 h-[0.42em] w-[90%]"
        />
      </h1>
      <div className="fade-in mt-8 flex flex-wrap justify-center gap-3.5" style={{ animationDelay: '1.3s' }}>
        <Link href="/products" className="btn btn-primary">
          Shop the drop
        </Link>
        <Link href="/category/lifting-straps" className="btn btn-ghost">
          Lifting Straps
        </Link>
      </div>
    </section>
  );
}

/** Two tapered speed streaks beside "SEASON 1" (drawn for the left side; mirror for the right). */
function SpeedStreaks({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 40"
      className={`fade-in absolute top-[34%] h-[0.42em] w-[0.85em] ${className}`}
      style={{ animationDelay: '1.1s', filter: 'drop-shadow(0 0 6px currentColor)' }}
    >
      <polygon points="0,26 100,10 100,17" fill="currentColor" />
      <polygon points="22,38 92,25 92,30" fill="currentColor" opacity="0.8" />
    </svg>
  );
}

/** The SHOP NOW button: a deeper shade of the box's colour, with text that reads on it. */
function buttonColours(hex: string): CSSProperties {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(c * 0.8)) as [number, number, number];
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
  return { background: `rgb(${r} ${g} ${b})`, color: light ? '#141318' : '#ffe6e1' };
}

/**
 * A photo box that floats gently up and down while a sweep of light crosses it
 * every few seconds. Each time the light passes, the box changes to the next
 * design in its category, round and round (it starts on the owner's pick).
 * The loop holds still while the box is hovered or focused, and for visitors
 * who prefer reduced motion. It is labelled with its category ("ELBOW WRAPS",
 * "WRIST WRAPS") in the lettering traced from the owner's concept, and its
 * label, frame, glow and SHOP NOW button all take the box's colour (from
 * `site.ts`). SHOP NOW opens the category. The box takes the first photo's
 * shape (every design has the same tall photo), so nothing is cut off.
 */
function FloatBox({
  slug,
  products,
  colour,
  loading,
  delay,
}: {
  slug: CategorySlug;
  /** The designs to loop through, the first one shown first. */
  products: ShopProduct[];
  /** The box's colour, as #rrggbb. */
  colour: string;
  loading: boolean;
  /** Seconds before the box flies in. */
  delay: number;
}) {
  const category = getCategory(slug)!;
  const count = products.length;
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const current = count ? step % count : 0;
  const first = products[0];
  const firstPhoto = first ? photoFor(first, TALL) : null;
  const aspect = first ? photoAspect(first, firstPhoto, TALL) : TALL;

  // The design that was just replaced stays underneath until the new one has faded in.
  useEffect(() => {
    if (leaving === null) return;
    const t = window.setTimeout(() => setLeaving(null), 900);
    return () => window.clearTimeout(t);
  }, [leaving]);

  /** Each sweep of light starts with the light across the middle: change design then. */
  const onSweep = (e: React.AnimationEvent) => {
    if (e.animationName !== 'sheen-loop' || paused || count < 2) return;
    setLeaving(current);
    setStep((n) => n + 1);
  };

  // Photos in the box: the one on show, the one fading out, and the next one (loading ahead)
  const shown = count ? [...new Set([leaving ?? current, current, (current + 1) % count])] : [];

  return (
    // Outer: flies in. Middle: follows the mouse. Inner: floats.
    <div
      className="cine-in relative w-[48%] shrink-0 md:w-[47%] md:max-w-[min(420px,46vh)]"
      style={{ animationDelay: `${delay}s` }}
    >
      <div data-depth="24" className="transition-transform duration-200 ease-out will-change-transform">
        <div className="float-bob">
          {first && firstPhoto ? (
            <Link
              href={`/category/${slug}`}
              className="group relative block"
              data-testid={`float-${slug}`}
              aria-label={`Shop ${category.name}`}
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              onFocus={() => setPaused(true)}
              onBlur={() => setPaused(false)}
            >
              <span
                className="sheen-loop @container relative isolate block overflow-hidden rounded-[18px] bg-plum md:rounded-[24px]"
                style={{
                  aspectRatio: aspect,
                  boxShadow: `0 0 0 2px ${colour}, 0 26px 80px -8px color-mix(in srgb, ${colour} 50%, transparent)`,
                }}
                onAnimationIteration={onSweep}
              >
                {shown.map((n) => {
                  const p = products[n];
                  const role = n === current ? 'current' : n === leaving ? 'leaving' : 'next';
                  return (
                    <img
                      key={p.id}
                      src={shopifySized(photoFor(p, TALL) ?? '', 800)}
                      alt={role === 'current' ? p.title : ''}
                      aria-hidden={role === 'current' ? undefined : true}
                      fetchPriority={n === 0 ? 'high' : undefined}
                      className="absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 group-hover:scale-[1.06]"
                      style={{
                        opacity: role === 'next' ? 0 : 1,
                        zIndex: role === 'current' ? 2 : role === 'leaving' ? 1 : 0,
                      }}
                      data-testid={role === 'current' ? `float-photo-${slug}` : undefined}
                    />
                  );
                })}
                {/* Category name across the top of the photo, sized to the box
                    (cqw = 1% of the box width) so it is just as big on phones */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 z-[3] bg-gradient-to-b from-black/45 to-transparent px-[3cqw] pb-[12cqw] pt-[6cqw] text-center"
                >
                  {hasBrushLabel(slug) ? (
                    <BrushLabel
                      slug={slug}
                      colour={colour}
                      className="mx-auto block -rotate-[4deg]"
                      style={{
                        filter: `drop-shadow(0 2px 2px rgba(0,0,0,0.85)) drop-shadow(0 0 12px ${colour}55)`,
                      }}
                    />
                  ) : (
                    <span
                      className="inline-block -rotate-3 whitespace-nowrap font-display text-[10cqw] uppercase leading-none"
                      style={{ color: colour, textShadow: '0 0.05em 0.12em rgba(0,0,0,0.85)' }}
                    >
                      {category.name}
                    </span>
                  )}
                </span>
              </span>
              <span
                aria-hidden="true"
                className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-5 py-2 font-paint text-[17px] leading-none tracking-wide shadow-[0_10px_30px_rgba(0,0,0,0.5)] transition-transform duration-200 group-hover:scale-110 md:-bottom-6 md:px-8 md:py-3.5 md:text-[24px]"
                style={buttonColours(colour)}
              >
                SHOP NOW
              </span>
            </Link>
          ) : (
            <div
              className={`rounded-[18px] md:rounded-[24px] ${loading ? 'skeleton' : 'bg-plum'}`}
              style={{ aspectRatio: TALL }}
            />
          )}
        </div>
      </div>
      {/* Coloured light on the "floor", shrinking as the box rises */}
      <div
        aria-hidden="true"
        className="float-shadow mx-auto mt-8 h-5 w-[80%] rounded-[50%] blur-xl"
        style={{ background: colour }}
      />
    </div>
  );
}

/** The boxes drift together with the mouse, without tilting (desktop only, off for reduced motion). */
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
          el.style.transform = `translate(${x * d}px, ${y * d}px)`;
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
