/**
 * Site-wide settings. Edit these values and redeploy to change them.
 * (Products, prices, stock and orders are managed in Shopify Admin instead.)
 */
export const SITE = {
  businessName: 'EP GEAR',
  /** One line about the brand, used in the footer. */
  tagline: 'Lifting straps, wrist wraps and elbow wraps covered in original anime-inspired art.',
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
    /**
     * The two floating boxes above "Season 1". Each shows one design with a
     * SHOP NOW button that opens it. These stay even when sold out; the
     * button then opens the category instead. "bloodhound" is the Bloodhound
     * elbow wrap, "limitless-energy" the Red Oni wrist wrap.
     */
    heroElbow: 'bloodhound',
    heroWrist: 'limitless-energy',
    /**
     * Photos for the three "Pick your gear" panels. "midnight-assassin" is
     * Knights Demise, "hellbound" is Blast Off, "creed-copy" is Komodo Dragon.
     */
    strapsPanel: 'midnight-assassin',
    wrapsPanel: 'hellbound',
    elbowPanel: 'creed-copy',
  },
};
