/**
 * How rare each design is, shown on its product page between the design's
 * name and its price (for example "LEGENDARY", in that rarity's colour).
 *
 * The owner decides which designs belong to which rarity. Designs that aren't
 * listed below simply show no rarity. Designs are listed by their Shopify
 * "handle" (the last part of the product's web address, /products/<handle>);
 * careful, handles can name a different design (see Gotchas in the README).
 */

export type RarityKey = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

/** The rarities, from least to most rare: the word shown and its colour. */
export const RARITIES: Record<RarityKey, { label: string; colour: string }> = {
  common: { label: 'Common', colour: '#c9ccd4' },
  uncommon: { label: 'Uncommon', colour: '#5ee07a' },
  rare: { label: 'Rare', colour: '#3fa9ff' },
  epic: { label: 'Epic', colour: '#b46bff' },
  legendary: { label: 'Legendary', colour: '#ff9a2e' },
  mythic: { label: 'Mythic', colour: '#ff3d6e' },
};

/** Each design's rarity, by handle. Waiting for the owner's groups. */
export const PRODUCT_RARITY: Record<string, RarityKey> = {};

/** A design's rarity (word and colour), or null if it has none. */
export function rarityOf(handle: string): { key: RarityKey; label: string; colour: string } | null {
  const key = PRODUCT_RARITY[handle];
  return key ? { key, ...RARITIES[key] } : null;
}
