import type { CSSProperties } from 'react';
import { Link } from 'wouter';
import type { ShopProduct } from '@workspace/api-client-react';
import { categorizeProduct, getCategory } from '@/lib/categories';
import { useImageTint } from '@/lib/tint';
import { useAddToCart } from '@/lib/cart';
import { hasRealOptions, shortSize } from '@/lib/shop';
import { useSale } from '@/lib/sale';
import { getProductImage } from '@/lib/utils';
import { ProductPhoto } from '@/components/ProductPhoto';
import { CardPrice, SaleTagIcon } from '@/components/Sale';
import { EditionLabel } from '@/components/Editions';
import { editionOf } from '@/content/editions';

export function ProductCard({ product, priority = false }: { product: ShopProduct; priority?: boolean }) {
  const category = getCategory(categorizeProduct(product));
  const image = getProductImage(product.handle, product.imageUrl);
  const tint = useImageTint(product.imageUrl);
  const href = `/products/${product.handle}`;
  const soldOut = !product.availableForSale;
  const sale = useSale();
  const edition = editionOf(product);
  // The box takes the main photo's own shape, so the photo fills it exactly.
  // On hover it swaps to the second photo only when that has the same shape;
  // otherwise the photo just zooms in a little.
  const aspect = product.imageAspectRatio ?? 4 / 5;
  const second = product.secondaryImageAspectRatio;
  const hoverSrc = second && Math.abs(second / aspect - 1) < 0.04 ? product.secondaryImageUrl : null;

  return (
    <article
      className="glow-card group relative flex h-full flex-col overflow-hidden rounded-3xl bg-plum"
      style={tint ? ({ '--glow': tint } as CSSProperties) : undefined}
      data-testid={`card-product-${product.handle}`}
    >
      <div className="relative overflow-hidden" style={{ aspectRatio: aspect }}>
        {/* Duplicate link for the big photo; hidden from keyboard/screen readers (the title link below is the real one). */}
        <Link href={href} tabIndex={-1} aria-hidden="true" className="absolute inset-0">
          <ProductPhoto
            src={image}
            hoverSrc={hoverSrc}
            alt=""
            priority={priority}
            fit={product.imageAspectRatio ? 'cover' : 'contain'}
            className="h-full w-full"
            imgClassName={hoverSrc ? undefined : 'group-hover:scale-[1.05]'}
          />
        </Link>
        {(edition || soldOut) && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-2.5 md:left-3.5 md:top-3.5">
            {edition && <EditionLabel edition={edition} className="text-[14px] sm:text-[17px] md:text-[19px]" />}
            {soldOut && <span className="chip bg-night/80 text-paper">Sold out</span>}
          </div>
        )}
        {sale.active && <SaleTagIcon className="absolute right-2 top-2 md:right-2.5 md:top-2.5" />}
        {!soldOut && <QuickAdd product={product} />}
      </div>

      <Link href={href} className="flex flex-1 flex-col gap-1.5 p-3.5 md:p-5">
        <h3 className="font-display text-[15px] leading-tight md:text-lg">{product.title}</h3>
        <p className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <CardPrice product={product} />
          <span className="text-sm text-haze">{category?.name}</span>
        </p>
      </Link>
    </article>
  );
}

function QuickAdd({ product }: { product: ShopProduct }) {
  const { addToCart, pendingVariantId } = useAddToCart();
  const variants = product.variants ?? [];
  if (variants.length === 0) return null;

  // A product without sizes gets a single "Add to cart" button.
  if (!hasRealOptions(variants)) {
    const v = variants[0]!;
    return (
      <div className="quick-add absolute inset-x-3 bottom-3">
        <button
          type="button"
          disabled={!v.availableForSale || pendingVariantId !== null}
          onClick={() => addToCart({ variantId: v.id, productTitle: product.title })}
          className="h-12 w-full rounded-full bg-paper font-bold text-night transition-colors hover:bg-sakura"
        >
          {pendingVariantId === v.id ? 'Adding…' : 'Add to cart'}
        </button>
      </div>
    );
  }

  return (
    <div
      className="quick-add absolute inset-x-3 bottom-3 flex items-center gap-1.5 rounded-full bg-paper p-1.5 pl-4 text-night shadow-xl"
      role="group"
      aria-label={`Add ${product.title} to cart`}
    >
      <span className="flex-1 whitespace-nowrap text-sm font-bold">Add to cart</span>
      {variants.slice(0, 5).map((v) => {
        const busy = pendingVariantId === v.id;
        return (
          <button
            key={v.id}
            type="button"
            disabled={!v.availableForSale || pendingVariantId !== null}
            onClick={() => addToCart({ variantId: v.id, productTitle: product.title, variantTitle: v.title })}
            aria-label={`Add size ${v.title}`}
            title={v.availableForSale ? v.title : `${v.title} — sold out`}
            className="grid h-9 min-w-9 place-items-center rounded-full bg-night/10 px-2 text-sm font-bold transition-colors hover:bg-night hover:text-paper disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 disabled:hover:bg-night/10 disabled:hover:text-night"
          >
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              shortSize(v.title)
            )}
          </button>
        );
      })}
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl bg-plum" aria-hidden="true">
      <div className="skeleton aspect-[4/5]" />
      <div className="space-y-2 p-4 md:p-5">
        <div className="skeleton h-4 w-2/3 rounded-full" />
        <div className="skeleton h-3 w-1/3 rounded-full" />
      </div>
    </div>
  );
}
