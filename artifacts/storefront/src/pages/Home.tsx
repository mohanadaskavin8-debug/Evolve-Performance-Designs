import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'wouter';
import { ShieldCheck, Sparkles, Ruler, Truck } from 'lucide-react';
import {
  useListFeaturedShopProducts,
  getListFeaturedShopProductsQueryKey,
  type ShopProduct,
} from '@workspace/api-client-react';
import { CATEGORIES, categorizeProduct, getCategory, type CategoryDef } from '@/lib/categories';
import {
  fromPrice,
  joinList,
  moneyShort,
  photoFor,
  pickProduct,
  priceLabel,
  productsInCategory,
  sizesOffered,
  useAllProducts,
} from '@/lib/shop';
import { getProductImage } from '@/lib/utils';
import { SITE } from '@/content/site';
import { ProductCard, ProductCardSkeleton } from '@/components/ProductCard';
import { ProductPhoto, shopifySized } from '@/components/ProductPhoto';
import { KanjiMark } from '@/components/KanjiMark';
import { RisingText } from '@/components/RisingText';
import { ShopUnavailable } from '@/components/ShopUnavailable';

export default function Home() {
  const { data, isLoading, isError } = useAllProducts();
  const products = data?.products ?? [];
  const straps = productsInCategory(products, 'lifting-straps');
  const wraps = productsInCategory(products, 'wrist-wraps');

  return (
    <div className="overflow-hidden">
      <Hero products={products} straps={straps} wraps={wraps} loading={isLoading} />

      {isError ? (
        <div className="px-5 md:px-12">
          <ShopUnavailable />
        </div>
      ) : (
        <div className="space-y-3">
          <MarqueeRow products={wraps} shape="wide" loading={isLoading} />
          <MarqueeRow products={straps} shape="tall" reverse loading={isLoading} />
        </div>
      )}

      <Perks sizes={sizesOffered(products)} />

      <section className="mx-auto max-w-[1440px] px-5 pt-20 md:px-12 md:pt-24">
        <h2 className="section-title">Pick your gear</h2>
        <p className="mt-2 max-w-xl text-haze">
          Straps lock your grip on pulls. Wraps keep your wrists stacked on presses.
        </p>
        <div className="mt-9 grid gap-5 md:grid-cols-2 md:gap-7">
          <CategorySign
            category={CATEGORIES[0]!}
            products={straps}
            art={pickProduct(straps, SITE.home.strapsPanel)}
            loading={isLoading}
          />
          <CategorySign
            category={CATEGORIES[1]!}
            products={wraps}
            art={pickProduct(wraps, SITE.home.wrapsPanel)}
            loading={isLoading}
          />
        </div>
      </section>

      <NewestDesigns total={products.length} />
    </div>
  );
}

/* ── Hero ─────────────────────────────────────────────────────────────────── */

function Hero({
  products,
  straps,
  wraps,
  loading,
}: {
  products: ShopProduct[];
  straps: ShopProduct[];
  wraps: ShopProduct[];
  loading: boolean;
}) {
  const stackRef = useRef<HTMLDivElement>(null);
  useParallax(stackRef);

  const main = pickProduct(straps.length ? straps : products, SITE.home.heroMain);
  const used = new Set(main ? [main.handle] : []);
  const sideA = pickProduct(wraps.length ? wraps : products, SITE.home.heroSide[0], used);
  if (sideA) used.add(sideA.handle);
  const sideB = pickProduct(wraps.length ? wraps : products, SITE.home.heroSide[1], used);

  return (
    <section className="relative isolate mx-auto grid max-w-[1440px] items-center gap-6 px-5 pb-14 pt-4 md:grid-cols-2 md:px-12 md:pb-20 md:pt-12 md:min-h-[640px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(620px 440px at 75% 45%, rgba(255,79,163,0.30), transparent 70%), radial-gradient(520px 380px at 8% 95%, rgba(63,230,224,0.14), transparent 70%)',
          maskImage: 'linear-gradient(to bottom, black 70%, transparent)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 70%, transparent)',
        }}
      />

      <div className="relative z-10">
        <h1
          className="font-display text-[clamp(56px,8.4vw,128px)] leading-[0.92]"
          style={{ textShadow: '0 0 40px rgba(255,79,163,0.45)' }}
        >
          <RisingText lines={['Beyond', 'strength.']} />
        </h1>
        <p
          className="fade-in mt-5 max-w-[30em] text-[17px] text-haze md:mt-7 md:text-xl"
          style={{ animationDelay: '0.9s' }}
        >
          Lifting straps and wrist wraps covered in original anime-inspired art. Built for heavy pulls, made to be seen.
        </p>
        <div className="fade-in mt-8 flex flex-wrap gap-3.5" style={{ animationDelay: '1.1s' }}>
          <Link href="/category/lifting-straps" className="btn btn-primary">
            Shop lifting straps
          </Link>
          <Link href="/category/wrist-wraps" className="btn btn-ghost">
            Shop wrist wraps
          </Link>
        </div>
      </div>

      <div
        ref={stackRef}
        className="relative order-first h-[380px] [perspective:1200px] md:order-none md:mr-[84px] md:h-[520px]"
      >
        <StackCard
          product={sideA}
          loading={loading}
          depth={18}
          delay={0.25}
          className="left-[2%] top-5 z-[2] h-[140px] w-[210px] opacity-90 md:h-[220px] md:w-[330px]"
        />
        <StackCard
          product={sideB}
          loading={loading}
          depth={12}
          delay={0.65}
          className="bottom-2.5 right-0 z-[2] h-[140px] w-[210px] opacity-90 md:h-[220px] md:w-[330px]"
        />
        <StackCard
          product={main}
          loading={loading}
          depth={34}
          delay={0.45}
          labelled
          className="left-1/2 top-[30px] z-[3] -ml-[105px] h-[310px] w-[210px] md:top-10 md:-ml-[150px] md:h-[440px] md:w-[300px]"
          ring
        />
      </div>

      <div
        className="absolute right-1.5 top-1 w-[34px] text-sakura/70 md:right-5 md:top-9 md:w-[60px]"
        aria-hidden="true"
      >
        <KanjiMark className="h-auto w-full" strokeWidth={30} />
      </div>
    </section>
  );
}

function StackCard({
  product,
  loading,
  depth,
  delay,
  className,
  labelled = false,
  ring = false,
}: {
  product: ShopProduct | undefined;
  loading: boolean;
  depth: number;
  delay: number;
  className: string;
  labelled?: boolean;
  ring?: boolean;
}) {
  const category = product ? getCategory(categorizeProduct(product)) : undefined;
  return (
    // Outer element runs the "deal in" animation; the inner one follows the mouse.
    <div className={`deal-in absolute ${className}`} style={{ animationDelay: `${delay}s` }}>
      <div
        data-depth={depth}
        className="h-full w-full transition-transform duration-200 ease-out will-change-transform"
      >
        {product ? (
          <Link
            href={`/products/${product.handle}`}
            className="relative block h-full w-full overflow-hidden rounded-[26px] shadow-[0_30px_80px_rgba(0,0,0,0.5)]"
            style={ring ? { boxShadow: '0 0 0 2px #ff4fa3, 0 30px 100px rgba(255,79,163,0.4)' } : undefined}
            aria-label={product.title}
          >
            <img
              src={shopifySized(getProductImage(product.handle, product.imageUrl), 800)}
              alt=""
              className="h-full w-full object-cover"
              fetchPriority={labelled ? 'high' : 'auto'}
            />
            {labelled && (
              <span className="absolute bottom-3.5 left-3.5 right-3.5 rounded-[14px] bg-paper px-3.5 py-2.5 leading-tight text-night md:right-auto">
                <strong className="block font-display text-[15px] font-normal md:text-[17px]">{product.title}</strong>
                <span className="text-[13px] font-medium md:text-sm">
                  {category?.name} · {priceLabel(product)}
                </span>
              </span>
            )}
          </Link>
        ) : (
          <div className={`h-full w-full rounded-[26px] ${loading ? 'skeleton' : 'bg-plum'}`} />
        )}
      </div>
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
  const tile =
    shape === 'wide'
      ? 'h-[146px] w-[220px] md:h-[200px] md:w-[300px]'
      : 'h-[210px] w-[140px] md:h-[270px] md:w-[180px]';
  const frameAspect = shape === 'wide' ? 300 / 200 : 180 / 270;
  if (loading) {
    return (
      <div className="flex gap-4 overflow-hidden px-5">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={`skeleton flex-none rounded-[20px] ${tile}`} />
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
          return (
            <Link
              key={`${p.id}-${i}`}
              href={`/products/${p.handle}`}
              className={`group relative flex-none overflow-hidden rounded-[20px] bg-plum ${tile}`}
              tabIndex={duplicate ? -1 : undefined}
              aria-hidden={duplicate ? true : undefined}
            >
              <img
                src={shopifySized(getProductImage(p.handle, photoFor(p, frameAspect)), 600)}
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
  const aqua = category.accent === 'aqua';
  const count = products.length;
  const price = fromPrice(products);
  return (
    <Link
      href={`/category/${category.slug}`}
      data-testid={`sign-${category.slug}`}
      className={`flicker-on-hover group relative isolate flex min-h-[280px] flex-col justify-end overflow-hidden rounded-[28px] p-6 transition-shadow duration-300 md:min-h-[400px] md:p-8 ${
        aqua
          ? 'shadow-[inset_0_0_0_2px_rgba(63,230,224,0.5)] hover:shadow-[inset_0_0_0_3px_#3fe6e0,0_0_70px_rgba(63,230,224,0.35)]'
          : 'shadow-[inset_0_0_0_2px_rgba(255,79,163,0.5)] hover:shadow-[inset_0_0_0_3px_#ff4fa3,0_0_70px_rgba(255,79,163,0.35)]'
      }`}
    >
      {art ? (
        <ProductPhoto
          src={getProductImage(art.handle, art.imageUrl)}
          alt=""
          className="absolute inset-0 -z-20"
          imgClassName="transition-transform duration-700 group-hover:scale-105"
        />
      ) : (
        <div className={`absolute inset-0 -z-20 ${loading ? 'skeleton' : 'bg-plum'}`} />
      )}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background: 'linear-gradient(180deg, rgba(18,12,43,0) 25%, rgba(18,12,43,0.6) 55%, rgba(18,12,43,0.96) 88%)',
        }}
      />
      <h3 className="text-[34px] [text-shadow:0_2px_18px_rgba(18,12,43,0.9)] md:text-5xl">{category.name}</h3>
      <p className="mt-2 text-haze [text-shadow:0_2px_18px_rgba(18,12,43,0.9)]">{category.tagline}</p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {count > 0 && <span className="chip">{count} designs</span>}
        {price && <span className={`chip ${aqua ? 'bg-aqua text-night' : 'bg-sakura text-night'}`}>From {price}</span>}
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
