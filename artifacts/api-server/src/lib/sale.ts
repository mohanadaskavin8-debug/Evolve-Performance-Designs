/**
 * Store-wide sale detection.
 *
 * The owner runs a sale by creating an *automatic* percentage discount in
 * Shopify Admin (Discounts → Create → Amount off order, or Amount off
 * products, method "Automatic"). Shopify's Storefront API has no field that
 * says "this discount exists", so we ask the way a shopper would: put one
 * item in a throwaway cart and see whether Shopify takes a percentage off by
 * itself. The site only shows sale prices and banners while that is true, so
 * what shoppers see always matches what checkout charges.
 *
 * The answer is kept for a few minutes (and cached by Vercel's CDN through
 * the route's Cache-Control header), so a busy site still only makes a
 * handful of probe carts an hour. Shopify never shows these carts to the
 * owner: they are not orders or abandoned checkouts.
 */
import { shopifyStorefrontRequest } from "./shopifyStorefrontClient";
import { logger } from "./logger";

export type SaleInfo = {
  active: boolean;
  /** Whole-store percentage off, e.g. 20 — null when no sale is running. */
  percentOff: number | null;
  /** The discount's title in Shopify (shoppers see it at checkout). */
  title: string | null;
};

export const NO_SALE: SaleInfo = { active: false, percentOff: null, title: null };

/** How long a probe answer is reused. */
const FRESH_MS = 5 * 60 * 1000;
/** After a failed probe, try again sooner. */
const RETRY_MS = 60 * 1000;

type ProbeAllocation = {
  __typename?: string;
  title?: string | null;
  discountApplication?: { value?: { percentage?: number | null } | null } | null;
};

export type ProbeCart = {
  discountAllocations?: ProbeAllocation[] | null;
  lines: { nodes: { discountAllocations?: ProbeAllocation[] | null }[] };
};

/**
 * The automatic percentage discount Shopify applied to a cart, if any. Fixed
 * amounts ($5 off) and discount codes are ignored: only "N% off" automatic
 * discounts count as a store-wide sale.
 */
export function saleFromProbeCart(cart: ProbeCart | null | undefined): SaleInfo {
  if (!cart) return NO_SALE;
  const allocations = [
    ...(cart.discountAllocations ?? []),
    ...cart.lines.nodes.flatMap((l) => l.discountAllocations ?? []),
  ];
  let best: SaleInfo = NO_SALE;
  for (const a of allocations) {
    if (a.__typename !== "CartAutomaticDiscountAllocation") continue;
    const pct = Number(a.discountApplication?.value?.percentage);
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) continue;
    if (best.percentOff == null || pct > best.percentOff) {
      best = { active: true, percentOff: Math.round(pct * 100) / 100, title: a.title?.trim() || null };
    }
  }
  return best;
}

const ALLOCATION_FIELDS = /* GraphQL */ `
  __typename
  discountApplication { value { ... on PricingPercentageValue { percentage } } }
  ... on CartAutomaticDiscountAllocation { title }
`;

async function probe(): Promise<SaleInfo> {
  const products = await shopifyStorefrontRequest<{
    products: { nodes: { variants: { nodes: { id: string; availableForSale: boolean }[] } }[] };
  }>(
    `query SaleProbeProducts {
      products(first: 20) { nodes { variants(first: 5) { nodes { id availableForSale } } } }
    }`,
  );
  const variant = products.products.nodes
    .flatMap((p) => p.variants.nodes)
    .find((v) => v.availableForSale);
  if (!variant) return NO_SALE;

  const created = await shopifyStorefrontRequest<{
    cartCreate: { cart: ProbeCart | null; userErrors: { message: string }[] };
  }>(
    `mutation SaleProbeCart($lines: [CartLineInput!]!) {
      cartCreate(input: { lines: $lines }) {
        cart {
          discountAllocations { ${ALLOCATION_FIELDS} }
          lines(first: 1) { nodes { discountAllocations { ${ALLOCATION_FIELDS} } } }
        }
        userErrors { message }
      }
    }`,
    { lines: [{ merchandiseId: variant.id, quantity: 1 }] },
  );
  return saleFromProbeCart(created.cartCreate.cart);
}

let cache: { value: SaleInfo; ok: boolean; until: number } | null = null;
let inflight: Promise<{ value: SaleInfo; ok: boolean }> | null = null;

/**
 * The current store-wide sale. Never throws: if Shopify can't be reached the
 * answer is "no sale" (`ok: false`), so the site simply shows normal prices.
 */
export async function getSale(now = Date.now()): Promise<{ value: SaleInfo; ok: boolean }> {
  if (cache && now < cache.until) return cache;
  if (!inflight) {
    inflight = probe()
      .then((value) => {
        cache = { value, ok: true, until: Date.now() + FRESH_MS };
        return cache;
      })
      .catch((err) => {
        logger.warn({ err }, "Sale check failed; showing normal prices");
        cache = { value: NO_SALE, ok: false, until: Date.now() + RETRY_MS };
        return cache;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
