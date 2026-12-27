import {
  useListShopProducts,
  getListShopProductsQueryKey,
  type ShopProduct,
  type ShopSale,
} from '@workspace/api-client-react';
import { formatPrice } from '@/lib/utils';
import { NO_SALE, salePrice } from '@/lib/sale';
import { categorizeProduct, type CategorySlug } from '@/lib/categories';

/** All products (the store has a few dozen at most). Shared cache across pages. */
export function useAllProducts() {
  return useListShopProducts(
    { limit: 50 },
    { query: { staleTime: 60_000, queryKey: getListShopProductsQueryKey({ limit: 50 }) } },
  );
}

export function productsInCategory(products: ShopProduct[], slug: CategorySlug): ShopProduct[] {
  return products.filter((p) => categorizeProduct(p) === slug);
}

/**
 * Find a product by handle, else fall back to the first other product with a
 * photo. Sold-out products are skipped, so the home page never shows off
 * something people can't buy (unless everything is sold out).
 */
export function pickProduct(
  products: ShopProduct[],
  handle: string | undefined,
  exclude: Set<string> = new Set(),
): ShopProduct | undefined {
  const usable = (p: ShopProduct) => !exclude.has(p.handle) && !!p.imageUrl && p.availableForSale;
  return (
    products.find((p) => p.handle === handle && usable(p)) ??
    products.find(usable) ??
    products.find((p) => !exclude.has(p.handle) && !!p.imageUrl)
  );
}

/**
 * The owner's own pick for a showcase spot (the hero boxes): that exact
 * design even while it is sold out, so the spot never changes by surprise.
 * Falls back like pickProduct when the handle doesn't exist.
 */
export function pickShowcase(products: ShopProduct[], handle: string | undefined): ShopProduct | undefined {
  return products.find((p) => p.handle === handle && !!p.imageUrl) ?? pickProduct(products, handle);
}

/**
 * The designs a hero box loops through: the owner's pick first (kept even when
 * sold out), then the category's other designs that are in stock and have a
 * photo, in the shop's order.
 */
export function showcaseLoop(products: ShopProduct[], handle: string | undefined): ShopProduct[] {
  const first = pickShowcase(products, handle);
  if (!first) return [];
  return [first, ...products.filter((p) => p !== first && p.availableForSale && !!p.imageUrl)];
}

/**
 * The product photo whose shape best fits a frame that is filled edge to
 * edge (frame width ÷ height), so as little as possible is cropped. A wrist
 * wrap's tall "rolled up" shot goes in tall frames and its wide "laid flat"
 * shot in wide frames. Keeps the main photo unless the other is clearly better.
 */
export function photoFor(p: ShopProduct, frameAspect: number): string | null {
  const main = p.imageUrl ?? null;
  const second = p.secondaryImageUrl ?? null;
  if (!main) return second;
  if (!second || !p.imageAspectRatio || !p.secondaryImageAspectRatio) return main;
  const miss = (aspect: number) => Math.abs(Math.log(aspect / frameAspect));
  return miss(p.secondaryImageAspectRatio) < miss(p.imageAspectRatio) - 0.2 ? second : main;
}

/** Shape (width ÷ height) of one of a product's photos, or `fallback` if unknown. */
export function photoAspect(p: ShopProduct, url: string | null, fallback: number): number {
  if (url && url === p.imageUrl && p.imageAspectRatio) return p.imageAspectRatio;
  if (url && url === p.secondaryImageUrl && p.secondaryImageAspectRatio) return p.secondaryImageAspectRatio;
  return fallback;
}

/** "$24.99", or "$24.99 – $29.99" when sizes are priced differently. */
export function priceLabel(p: Pick<ShopProduct, 'priceMinInCents' | 'priceMaxInCents'>): string {
  if (!p.priceMinInCents) return '';
  return p.priceMinInCents === p.priceMaxInCents
    ? formatPrice(p.priceMinInCents)
    : `${formatPrice(p.priceMinInCents)} – ${formatPrice(p.priceMaxInCents)}`;
}

/** Lowest price in a list of products, for "from $24.99" labels (after the sale, if one is on). */
export function fromPrice(products: ShopProduct[], sale: ShopSale = NO_SALE): string {
  const prices = products.map((p) => p.priceMinInCents).filter((c) => c > 0);
  return prices.length ? formatPrice(salePrice(Math.min(...prices), sale)) : '';
}

const SIZE_SHORT: Record<string, string> = {
  'extra small': 'XS',
  'x-small': 'XS',
  small: 'S',
  medium: 'M',
  large: 'L',
  'extra large': 'XL',
  'x-large': 'XL',
};

/** "Small" → "S" for compact size buttons; other option names pass through. */
export function shortSize(title: string): string {
  return SIZE_SHORT[title.trim().toLowerCase()] ?? title;
}

/** Shopify names the only variant of a product without options "Default Title". */
export function hasRealOptions(variants: { title: string }[]): boolean {
  return !(variants.length === 1 && variants[0]?.title === 'Default Title');
}

/** Every size name offered across these products, in first-seen order. */
export function sizesOffered(products: ShopProduct[]): string[] {
  const seen: string[] = [];
  for (const p of products) {
    for (const v of p.variants ?? []) {
      if (v.title !== 'Default Title' && !seen.includes(v.title)) seen.push(v.title);
    }
  }
  return seen;
}

/** ["S", "M", "L"] → "S, M and L" */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** 7500 → "$75", 2499 → "$24.99" */
export function moneyShort(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : formatPrice(cents);
}
