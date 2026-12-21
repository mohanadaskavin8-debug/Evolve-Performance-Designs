import { useListShopProducts, getListShopProductsQueryKey, type ShopProduct } from '@workspace/api-client-react';
import { formatPrice } from '@/lib/utils';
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

/** Find a product by handle, else fall back to the first product in the list. */
export function pickProduct(
  products: ShopProduct[],
  handle: string | undefined,
  exclude: Set<string> = new Set(),
): ShopProduct | undefined {
  const byHandle = handle ? products.find((p) => p.handle === handle && !exclude.has(p.handle)) : undefined;
  return byHandle ?? products.find((p) => !exclude.has(p.handle) && p.imageUrl);
}

/** "$24.99", or "$24.99 – $29.99" when sizes are priced differently. */
export function priceLabel(p: Pick<ShopProduct, 'priceMinInCents' | 'priceMaxInCents'>): string {
  if (!p.priceMinInCents) return '';
  return p.priceMinInCents === p.priceMaxInCents
    ? formatPrice(p.priceMinInCents)
    : `${formatPrice(p.priceMinInCents)} – ${formatPrice(p.priceMaxInCents)}`;
}

/** Lowest price in a list of products, for "from $24.99" labels. */
export function fromPrice(products: ShopProduct[]): string {
  const prices = products.map((p) => p.priceMinInCents).filter((c) => c > 0);
  return prices.length ? formatPrice(Math.min(...prices)) : '';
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
