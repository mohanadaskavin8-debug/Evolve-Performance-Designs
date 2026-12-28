/**
 * The two editions every wrist and elbow wrap comes in, COMP and ADVANCED,
 * with the owner's own write-ups. Shown on the home page ("COMP or
 * ADVANCED?"), on product pages and as a small label on product cards.
 *
 * Which edition a design is comes from Shopify: give the product the tag
 * COMP or ADVANCED (Shopify Admin → Products → the product → Tags). Designs
 * can also be listed here by handle instead; a Shopify tag wins.
 */
export type EditionKey = 'comp' | 'advanced';

export const EDITIONS: Record<EditionKey, { label: string; colour: string }> = {
  comp: { label: 'COMP', colour: '#ff5533' },
  advanced: { label: 'ADVANCED', colour: '#3fe6e0' },
};

export type EditionWriteUp = {
  edition: EditionKey;
  category: 'elbow-wraps' | 'wrist-wraps';
  headline: string;
  body: string[];
  /** How firm the support is, from the owner's wording. */
  support: { word: 'Firm' | 'Moderate'; level: 1 | 2 | 3 };
  features: string[];
};

/** The owner's write-up for each edition of each kind of wrap (there is no ADVANCED elbow wrap). */
export const EDITION_WRITE_UPS: EditionWriteUp[] = [
  {
    edition: 'comp',
    category: 'elbow-wraps',
    headline: 'Built for VERY intense training and heavy lifting.',
    body: [
      'Featuring a polyester outer knit, rubber inner knit and secure nylon Velcro fastening, our COMP elbow wraps are reinforced with high-strength Kevlar stitching for enhanced durability and firm compression during demanding sets.',
    ],
    support: { word: 'Firm', level: 3 },
    features: ['Polyester outer knit', 'Rubber inner knit', 'Nylon Velcro fastening', 'High-strength Kevlar stitching'],
  },
  {
    edition: 'comp',
    category: 'wrist-wraps',
    headline: 'Engineered for serious lifters seeking firm wrist support, comfort and durability.',
    body: [
      'Featuring a polyester outer knit, rubber inner knit and secure nylon Velcro fastening, our COMP wrist wraps are reinforced with durable polyester and Kevlar stitching for consistent performance through demanding training sessions.',
    ],
    support: { word: 'Firm', level: 3 },
    features: ['Polyester outer knit', 'Rubber inner knit', 'Nylon Velcro fastening', 'Polyester and Kevlar stitching'],
  },
  {
    edition: 'advanced',
    category: 'wrist-wraps',
    headline: 'Designed for everyday comfort, reliable wrist support and moderate compression.',
    body: [
      'The ADVANCED Series combines a durable polyester outer knit, flexible rubber inner knit, with reinforced polyester stitching for lasting durability.',
      'Ideal for daily activities, added support during mild wrist discomfort and regular weight and sports training. Offering flexibility that balances comfort, stability and dependable performance.',
    ],
    support: { word: 'Moderate', level: 2 },
    features: ['Polyester outer knit', 'Flexible rubber inner knit', 'Reinforced polyester stitching'],
  },
];

/** Designs listed by handle, for any not tagged in Shopify. Empty: editions come from Shopify tags. */
export const EDITION_BY_HANDLE: Record<string, EditionKey> = {};

const TAG_NAMES: Record<string, EditionKey> = {
  comp: 'comp',
  compedition: 'comp',
  compseries: 'comp',
  advanced: 'advanced',
  advancededition: 'advanced',
  advancedseries: 'advanced',
};

/** A design's edition: its Shopify tag (COMP / ADVANCED, any capitals), else the list above. */
export function editionOf(product: { handle: string; tags?: string[] | null }): EditionKey | null {
  for (const tag of product.tags ?? []) {
    const key = TAG_NAMES[tag.toLowerCase().replace(/[^a-z]/g, '')];
    if (key) return key;
  }
  return EDITION_BY_HANDLE[product.handle] ?? null;
}

/** The write-up for one edition of one kind of wrap, if there is one. */
export function editionWriteUp(edition: EditionKey | null, category: string | undefined) {
  return EDITION_WRITE_UPS.find((w) => w.edition === edition && w.category === category) ?? null;
}
