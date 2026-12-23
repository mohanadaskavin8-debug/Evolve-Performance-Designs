/**
 * Site-wide settings. Edit these values and redeploy to change them.
 * (Products, prices, stock and orders are managed in Shopify Admin instead.)
 */
export const SITE = {
  businessName: 'EP Gear',
  /** One line about the brand, used in the footer. */
  tagline: 'Lifting straps and wrist wraps covered in original anime-inspired art.',
  /** Thin bar across the very top of every page. Set to null to hide it. */
  announcementBanner: 'Free worldwide shipping on orders over $75' as string | null,
  /**
   * Orders at or above this amount (in cents) get free shipping. Only used to
   * show the "add $X for free shipping" bar in the cart — the actual shipping
   * rates are set in Shopify Admin → Settings → Shipping. Set to null to hide.
   */
  freeShippingThresholdCents: 7500 as number | null,
  /** Customer messages from the Support page are addressed here. */
  supportEmail: 'support@evolveperformance.com',

  /**
   * Which products the home page shows, by Shopify "handle" — the last part
   * of a product's web address (/products/<handle>). If a handle stops
   * existing or sells out, the page simply picks another product from the same category.
   */
  home: {
    /** Wide card at the front of the hero (a lifting strap looks best). "night-ops" is Akira Nights. */
    heroMain: 'night-ops',
    /** The two tall cards behind it (wrist wraps look best). */
    heroSide: ['test', 'soccer'],
    /** Background art for the two "Pick your gear" panels. */
    strapsPanel: 'midnight-assassin',
    wrapsPanel: 'hellbound',
  },
};
