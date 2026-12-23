/**
 * Product categories for the storefront flow:
 * Home (category cards) → Category page (design cards) → Product detail.
 *
 * Categorization is driven by the Shopify "Product type" field (productType).
 * Products with no type fall back to a title/handle keyword match, then to
 * Wrist Wraps because the owner's first catalog consisted of wrist wraps.
 */

export type CategorySlug = 'lifting-straps' | 'wrist-wraps' | 'elbow-wraps';

export type Accent = 'aqua' | 'sakura' | 'gold';

/** Tailwind classes and colours for each category accent. */
export const ACCENT_STYLES: Record<Accent, { chip: string; button: string; rgb: string }> = {
  aqua: { chip: 'bg-aqua text-night', button: 'btn-ghost', rgb: '63,230,224' },
  sakura: { chip: 'bg-sakura text-night', button: 'btn-primary', rgb: '255,79,163' },
  gold: { chip: 'bg-gold text-night', button: 'btn-gold', rgb: '255,178,62' },
};

export interface CategoryDef {
  slug: CategorySlug;
  /** Name as shown on the site (sentence case). */
  name: string;
  /** What it's for, in a few words. */
  tagline: string;
  /** A sentence or two shown at the top of the category page. */
  intro: string;
  /** Neon accent used for this category's panels and highlights. */
  accent: Accent;
  /** Shopify "Product type" value that assigns a product to this category. */
  productType: string;
}

export const CATEGORIES: CategoryDef[] = [
  {
    slug: 'lifting-straps',
    name: 'Lifting Straps',
    tagline: 'For deadlifts, rows and shrugs.',
    intro: 'Straps lock your grip to the bar, so your back and legs can keep pulling after your hands would quit.',
    accent: 'aqua',
    productType: 'Lifting Straps',
  },
  {
    slug: 'wrist-wraps',
    name: 'Wrist Wraps',
    tagline: 'For bench, overhead and dips.',
    intro: 'Wraps keep your wrists stacked and supported under heavy presses.',
    accent: 'sakura',
    productType: 'Wrist Wraps',
  },
  {
    slug: 'elbow-wraps',
    name: 'Elbow Wraps',
    tagline: 'For heavy presses and squats.',
    intro: 'Elbow wraps keep your elbows snug and warm, for extra support when the weight gets heavy.',
    accent: 'gold',
    productType: 'Elbow Supports',
  },
];

/** Old addresses that still open the right category. */
const SLUG_ALIASES: Record<string, CategorySlug> = { 'elbow-straps': 'elbow-wraps' };

export function getCategory(slug: string | undefined): CategoryDef | undefined {
  const wanted = (slug && SLUG_ALIASES[slug]) || slug;
  return CATEGORIES.find((c) => c.slug === wanted);
}

interface CategorizableProduct {
  productType?: string | null;
  title?: string;
  handle?: string;
}

/**
 * Designs the owner has confirmed are Wrist Wraps even though their
 * Shopify "Product type" is still empty. Matched against title + handle
 * (lowercase). Setting Product type = "Wrist Wraps" in Shopify Admin
 * always takes priority over this list.
 */
const WRIST_WRAP_DESIGNS = ['knight at night', 'tokyo drift'];

/** Decide which category a product belongs to. Untyped products default to wrist wraps. */
export function categorizeProduct(p: CategorizableProduct): CategorySlug {
  const type = (p.productType ?? '').toLowerCase();
  // Shopify product types used by this store: "Weight Lifting Wrist Wraps",
  // "Weight Lifting Straps" and "Elbow Supports".
  // Check elbow and wrist before "strap", which is the broadest word.
  if (type.includes('elbow')) return 'elbow-wraps';
  if (type.includes('wrist wrap') || type.includes('wrist')) return 'wrist-wraps';
  if (type.includes('lifting strap') || type.includes('strap')) return 'lifting-straps';

  // No explicit type set in Shopify — fall back to name matching.
  // Note: Shopify keeps the original handle when a product is renamed, so a
  // stale handle can still carry meaning — e.g. the design now titled
  // "Soccer" kept its original "wrist-wraps" handle and is intentionally
  // kept in Wrist Wraps by this match.
  const text = `${p.title ?? ''} ${p.handle ?? ''}`.toLowerCase();
  if (text.includes('elbow')) return 'elbow-wraps';
  if (text.includes('wrist')) return 'wrist-wraps';
  if (WRIST_WRAP_DESIGNS.some((name) => text.includes(name))) return 'wrist-wraps';
  return 'wrist-wraps';
}
