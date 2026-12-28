import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useRoute } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, Gem, Minus, Plus, ShieldCheck, Star, Truck, Undo2 } from 'lucide-react';
import { useGetShopProductByHandle, type ShopProductDetail, type ShopVariant } from '@workspace/api-client-react';
import { ACCENT_STYLES, categorizeProduct, getCategory } from '@/lib/categories';
import { formatPrice, getProductImage, cn } from '@/lib/utils';
import { useAddToCart, useBuyNow } from '@/lib/cart';
import { pointsFor, useAccount } from '@/lib/account';
import { useImageHue, useImageTint } from '@/lib/tint';
import { usePageTheme } from '@/lib/pageTheme';
import { useImageAspect, useImageAspects } from '@/lib/photo';
import { hasRealOptions, moneyShort, productsInCategory, useAllProducts } from '@/lib/shop';
import { SITE } from '@/content/site';
import { rarityOf } from '@/content/rarity';
import { editionOf, editionWriteUp } from '@/content/editions';
import { EditionDetails, EditionLabel } from '@/components/Editions';
import { percentLabel, salePrice, useSale } from '@/lib/sale';
import { ProductPhoto, shopifySized } from '@/components/ProductPhoto';
import { ProductCard } from '@/components/ProductCard';
import NotFound from '@/pages/not-found';

export default function ProductDetail() {
  const [, params] = useRoute('/products/:slug');
  const handle = params?.slug || '';
  const {
    data: product,
    isLoading,
    error,
  } = useGetShopProductByHandle(handle, {
    query: { enabled: !!handle, queryKey: ['product', handle], retry: false },
  });
  // The page background takes on the product's colour. Kept here (not in
  // ProductView) so it glides from one product's colour to the next.
  usePageTheme(useImageHue(product ? (product.imageUrl ?? product.images[0]) : null));

  if (isLoading) return <ProductSkeleton />;
  if ((error as { status?: number } | null)?.status === 404 || (!error && !product)) return <NotFound />;
  if (error || !product) {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center">
        <h1 className="text-3xl">This design didn’t load</h1>
        <p className="mt-3 text-haze">Please refresh the page in a minute.</p>
      </div>
    );
  }
  // key: reset selections when moving from one product to another
  return <ProductView key={product.id} product={product} />;
}

function ProductView({ product }: { product: ShopProductDetail }) {
  const category = getCategory(categorizeProduct(product));
  const images = product.images.length ? product.images : [getProductImage(product.handle, product.imageUrl)];
  const tint = useImageTint(images[0]);
  const showSizes = hasRealOptions(product.variants);

  const [variantId, setVariantId] = useState<string | null>(
    () => (product.variants.find((v) => v.availableForSale) ?? product.variants[0])?.id ?? null,
  );
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const { addToCart, isAdding } = useAddToCart();
  const { buyNow, isBuying } = useBuyNow();
  const account = useAccount();
  const firstAspect = useImageAspect(images[0]);

  const variant = product.variants.find((v) => v.id === variantId);
  const soldOut = !variant || !variant.availableForSale;
  const price = variant?.priceInCents ?? product.variants[0]?.priceInCents;
  const compareAt = variant?.compareAtPriceInCents ?? product.compareAtPriceInCents;
  const sale = useSale();
  // During a sale the shopper pays `now`; the regular price is shown struck through.
  const now = price != null ? salePrice(price, sale) : undefined;
  const was = sale.active ? price : compareAt && price != null && compareAt > price ? compareAt : null;
  const rarity = rarityOf(product.handle);
  const edition = editionOf(product);
  const editionText = editionWriteUp(edition, category?.slug);

  const buttonRef = useRef<HTMLDivElement>(null);
  const [buttonVisible, setButtonVisible] = useState(true);
  useEffect(() => {
    const el = buttonRef.current;
    if (!el) return;
    // Show the sticky bar only after the main button has scrolled up out of view.
    const io = new IntersectionObserver(([entry]) =>
      setButtonVisible(entry!.isIntersecting || entry!.boundingClientRect.top > 0),
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  async function add() {
    if (!variant || soldOut) return;
    const ok = await addToCart({
      variantId: variant.id,
      quantity,
      productTitle: product.title,
      variantTitle: showSizes ? variant.title : undefined,
    });
    if (ok) {
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 2200);
    }
  }

  function buy() {
    if (!variant || soldOut) return;
    buyNow({ variantId: variant.id, quantity });
  }

  const spinner = (label: string) => (
    <span
      className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-label={label}
    />
  );

  const buttonLabel = isAdding ? (
    spinner('Adding')
  ) : justAdded ? (
    <>
      <Check className="h-5 w-5" aria-hidden="true" /> Added
    </>
  ) : soldOut ? (
    'Sold out'
  ) : (
    'Add to cart'
  );

  return (
    <div className="relative isolate" style={tint ? ({ '--glow': tint } as CSSProperties) : undefined}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px]"
        style={{
          background: `radial-gradient(700px 480px at 25% 30%, color-mix(in srgb, var(--glow, #ff4fa3) 26%, transparent), transparent 70%)`,
        }}
      />

      <div className="mx-auto max-w-[1440px] px-5 pt-6 md:px-12 md:pt-10">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-haze">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/products" className="hover:text-paper">
                All designs
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            {category && (
              <>
                <li>
                  <Link href={`/category/${category.slug}`} className="hover:text-paper">
                    {category.name}
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
              </>
            )}
            <li aria-current="page" className="text-paper">
              {product.title}
            </li>
          </ol>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
          <Gallery images={images} title={product.title} />

          <div className="lg:sticky lg:top-28 lg:self-start">
            <div className="flex flex-wrap items-center gap-2.5">
              {category && (
                <Link href={`/category/${category.slug}`} className={cn('chip', ACCENT_STYLES[category.accent].chip)}>
                  {category.name}
                </Link>
              )}
              {edition && <EditionLabel edition={edition} className="ml-1 text-[24px] md:text-[27px]" />}
            </div>
            <h1
              className="mt-4 text-[40px] leading-[1.02] md:text-[56px]"
              style={{ textShadow: '0 0 36px color-mix(in srgb, var(--glow, #ff4fa3) 45%, transparent)' }}
            >
              {product.title}
            </h1>
            {rarity && (
              <p
                className="mt-3 flex items-center gap-2 font-display text-[16px] uppercase tracking-[0.22em] md:text-[18px]"
                style={{ color: rarity.colour, textShadow: `0 0 18px ${rarity.colour}99` }}
                data-testid="text-rarity"
              >
                <Gem className="h-[1.1em] w-[1.1em]" aria-hidden="true" />
                <span className="sr-only">Rarity: </span>
                {rarity.label}
              </p>
            )}
            {sale.active && (
              <p className="mt-4 flex flex-wrap items-center gap-3" data-testid="text-on-sale">
                <span
                  className="-rotate-2 font-paint text-[32px] uppercase leading-none tracking-wide text-gold md:text-[38px]"
                  style={{ textShadow: '0 0 22px rgba(255,178,62,0.55), 0 2px 8px rgba(0,0,0,0.6)' }}
                >
                  {SITE.sale.badge}
                </span>
                <span className="chip bg-sakura font-bold text-night">{percentLabel(sale)} off</span>
              </p>
            )}
            <div className={cn('flex flex-wrap items-baseline gap-x-3 gap-y-1', sale.active ? 'mt-3' : 'mt-4')}>
              <span className="text-[28px] font-bold text-gold">{formatPrice(now)}</span>
              {was != null && now != null && was > now && (
                <s className="text-lg text-haze">
                  <span className="sr-only">Was </span>
                  {formatPrice(was)}
                </s>
              )}
              {sale.active && price != null && now != null && price > now && (
                <span className="text-sm font-bold text-sakura">You save {formatPrice((price - now) * quantity)}</span>
              )}
            </div>
            {account.enabled && now != null && pointsFor(now * quantity, account.program.pointsPerDollar) > 0 && (
              <Link
                href="/account"
                className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-gold/90 hover:text-gold"
                data-testid="text-earn-points"
              >
                <Star className="h-4 w-4" aria-hidden="true" />
                Earn {pointsFor(now * quantity, account.program.pointsPerDollar)} reward points
              </Link>
            )}

            {showSizes && (
              <fieldset className="mt-8">
                <legend className="mb-3 font-bold">
                  Size{variant ? <span className="font-normal text-haze"> · {variant.title}</span> : null}
                </legend>
                <div className="flex flex-wrap gap-2.5">
                  {product.variants.map((v) => (
                    <SizeButton
                      key={v.id}
                      variant={v}
                      selected={v.id === variantId}
                      onSelect={() => setVariantId(v.id)}
                    />
                  ))}
                </div>
              </fieldset>
            )}

            <div ref={buttonRef} className="mt-8 space-y-3">
              <div className="flex gap-3">
                <QuantityStepper value={quantity} onChange={setQuantity} disabled={soldOut} />
                <button
                  type="button"
                  onClick={add}
                  disabled={soldOut || isAdding || isBuying}
                  className="btn btn-primary h-14 flex-1"
                  data-testid="button-add-to-cart"
                >
                  {buttonLabel}
                </button>
              </div>
              {!soldOut && (
                <button
                  type="button"
                  onClick={buy}
                  disabled={isBuying || isAdding}
                  className="btn btn-light h-14 w-full"
                  data-testid="button-buy-now"
                >
                  {isBuying ? spinner('Opening checkout') : 'Buy now'}
                </button>
              )}
            </div>

            <ul className="mt-6 space-y-2.5 text-[15px] text-haze">
              {SITE.freeShippingThresholdCents && (
                <li className="flex items-center gap-2.5">
                  <Truck className="h-5 w-5 text-aqua" aria-hidden="true" /> Free worldwide shipping on orders over{' '}
                  {moneyShort(SITE.freeShippingThresholdCents)}
                </li>
              )}
              <li className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-aqua" aria-hidden="true" /> Secure checkout by Shopify
              </li>
            </ul>

            {editionText && <EditionDetails writeUp={editionText} />}

            {product.description && (
              <div className="mt-9 border-t border-paper/10 pt-7">
                <h2 className="text-xl">About this design</h2>
                <p className="mt-3 whitespace-pre-line leading-relaxed text-haze">{product.description}</p>
              </div>
            )}

            <div className="mt-7 divide-y divide-paper/10 border-y border-paper/10">
              <Details icon={<Truck className="h-5 w-5" />} title="Shipping">
                We ship worldwide. Shipping options and prices are shown at checkout
                {SITE.freeShippingThresholdCents
                  ? `, and orders over ${moneyShort(SITE.freeShippingThresholdCents)} ship free`
                  : ''}
                .{' '}
                <Link href="/pages/shipping-policy" className="text-aqua underline-offset-4 hover:underline">
                  Shipping policy
                </Link>
              </Details>
              <Details icon={<Undo2 className="h-5 w-5" />} title="Returns">
                All sales are final, except for items that arrive damaged, defective or incorrect. Your legal rights as
                a customer still apply.{' '}
                <Link href="/pages/return-policy" className="text-aqua underline-offset-4 hover:underline">
                  Return policy
                </Link>
              </Details>
            </div>
          </div>
        </div>
      </div>

      <RelatedDesigns product={product} />

      {/* Phones: keep "Add to cart" in reach once the main button scrolls away */}
      <AnimatePresence>
        {!buttonVisible && (
          <motion.div
            initial={{ y: '110%' }}
            animate={{ y: 0 }}
            exit={{ y: '110%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="fixed inset-x-0 bottom-0 z-30 border-t border-paper/10 bg-night/90 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden"
          >
            <div className="flex items-center gap-2.5">
              <img
                src={shopifySized(images[0]!, 120)}
                alt=""
                className="h-12 shrink-0 rounded-lg bg-plum object-cover"
                style={{ aspectRatio: firstAspect }}
              />
              <button
                type="button"
                onClick={add}
                disabled={soldOut || isAdding || isBuying}
                className="btn btn-primary h-12 flex-1 px-3 text-[15px]"
              >
                {buttonLabel}
              </button>
              {!soldOut && (
                <button
                  type="button"
                  onClick={buy}
                  disabled={isBuying || isAdding}
                  className="btn btn-light h-12 flex-1 px-3 text-[15px]"
                >
                  {isBuying ? spinner('Opening checkout') : 'Buy now'}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Gallery({ images, title }: { images: string[]; title: string }) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const touchX = useRef<number | null>(null);
  const many = images.length > 1;
  // Each photo's own shape, so the frame always fits the photo exactly.
  const aspects = useImageAspects(images);
  const aspect = aspects[index] ?? 4 / 5;

  const go = (next: number) => {
    setDirection(next > index ? 1 : -1);
    setIndex((next + images.length) % images.length);
  };

  return (
    <div>
      <div
        className="relative mx-auto overflow-hidden rounded-[28px] bg-plum"
        style={{
          aspectRatio: aspect,
          // Never taller than most of the screen; narrower instead.
          width: `min(100%, calc(74vh * ${aspect}))`,
          boxShadow:
            '0 0 0 2px color-mix(in srgb, var(--glow, #ff4fa3) 70%, transparent), 0 30px 90px color-mix(in srgb, var(--glow, #ff4fa3) 30%, transparent)',
        }}
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX.current;
          if (Math.abs(dx) > 45) go(index + (dx < 0 ? 1 : -1));
          touchX.current = null;
        }}
      >
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={index}
            custom={direction}
            initial={{ opacity: 0, x: direction * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -40 }}
            transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
            className="absolute inset-0"
          >
            <ProductPhoto
              src={images[index]!}
              alt={`${title}, photo ${index + 1} of ${images.length}`}
              priority
              fit="cover"
              className="h-full w-full"
            />
          </motion.div>
        </AnimatePresence>

        {many && (
          <>
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-night/70 backdrop-blur-md transition-colors hover:bg-sakura hover:text-night"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-night/70 backdrop-blur-md transition-colors hover:bg-sakura hover:text-night"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-night/75 px-3 py-1 text-sm font-bold backdrop-blur-md">
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {many && (
        <div className="mt-4 flex justify-center gap-3 overflow-x-auto pb-1" role="group" aria-label="Product photos">
          {images.map((src, i) => (
            <button
              key={`${src}-${i}`}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === index}
              className={cn(
                'h-20 shrink-0 overflow-hidden rounded-2xl bg-plum transition-[box-shadow,opacity] md:h-24',
                i === index ? 'shadow-[0_0_0_2px_var(--color-paper)]' : 'opacity-60 hover:opacity-100',
              )}
              style={{ aspectRatio: aspects[i] }}
            >
              <img src={shopifySized(src, 300)} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SizeButton({
  variant,
  selected,
  onSelect,
}: {
  variant: ShopVariant;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!variant.availableForSale}
      aria-pressed={selected}
      className={cn(
        'h-12 min-w-[84px] rounded-full px-5 font-bold transition-[background-color,color,box-shadow]',
        selected
          ? 'bg-paper text-night shadow-[0_0_24px_color-mix(in_srgb,var(--glow,#ff4fa3)_45%,transparent)]'
          : 'bg-paper/10 text-paper hover:bg-paper/20',
        !variant.availableForSale &&
          'cursor-not-allowed bg-transparent text-haze/50 line-through ring-1 ring-paper/10 hover:bg-transparent',
      )}
    >
      {variant.title}
    </button>
  );
}

function QuantityStepper({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex h-14 items-center rounded-full bg-paper/10" role="group" aria-label="Quantity">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={disabled || value <= 1}
        aria-label="One less"
        className="grid h-14 w-12 place-items-center rounded-full transition-colors hover:text-sakura disabled:opacity-40"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-6 text-center font-bold" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(20, value + 1))}
        disabled={disabled || value >= 20}
        aria-label="One more"
        className="grid h-14 w-12 place-items-center rounded-full transition-colors hover:text-sakura disabled:opacity-40"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function Details({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <details className="group py-4">
      <summary className="flex cursor-pointer list-none items-center gap-3 font-bold [&::-webkit-details-marker]:hidden">
        <span className="text-aqua">{icon}</span>
        <span className="flex-1">{title}</span>
        <Plus className="h-5 w-5 text-haze transition-transform duration-300 group-open:rotate-45" aria-hidden="true" />
      </summary>
      <p className="mt-3 pl-8 leading-relaxed text-haze">{children}</p>
    </details>
  );
}

function RelatedDesigns({ product }: { product: ShopProductDetail }) {
  const { data } = useAllProducts();
  const slug = categorizeProduct(product);
  const category = getCategory(slug);
  const related = productsInCategory(data?.products ?? [], slug)
    .filter((p) => p.handle !== product.handle)
    .slice(0, 4);
  if (related.length === 0 || !category) return null;
  return (
    <section className="mx-auto max-w-[1440px] px-5 pt-20 md:px-12 md:pt-28">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="section-title">More {category.name.toLowerCase()}</h2>
        <Link href={`/category/${category.slug}`} className="font-bold text-aqua underline-offset-4 hover:underline">
          See all {category.name.toLowerCase()}
        </Link>
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
        {related.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div
      className="mx-auto grid max-w-[1440px] gap-8 px-5 pt-16 md:px-12 lg:grid-cols-[1.1fr_1fr] lg:gap-14"
      aria-busy="true"
    >
      <div className="skeleton mx-auto aspect-[4/5] w-[min(100%,calc(74vh*0.8))] rounded-[28px]" />
      <div className="space-y-4 pt-4">
        <div className="skeleton h-8 w-32 rounded-full" />
        <div className="skeleton h-14 w-3/4 rounded-2xl" />
        <div className="skeleton h-8 w-28 rounded-full" />
        <div className="flex gap-3 pt-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-12 w-24 rounded-full" />
          ))}
        </div>
        <div className="skeleton mt-6 h-14 w-full rounded-full" />
      </div>
    </div>
  );
}
