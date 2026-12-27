/**
 * Site-wide settings. Edit these values and redeploy to change them.
 * (Products, prices, stock and orders are managed in Shopify Admin instead.)
 */
export const SITE = {
  businessName: 'EP GEAR',
  /**
   * The word written next to the EP logo (header, footer, logo intro). The
   * logo already says "EP", so it reads [logo] GEAR.
   */
  logoWord: 'GEAR',
  /**
   * Wording for a store-wide sale. The sale itself is an automatic discount
   * in Shopify Admin (see README, "Running a sale"); the site shows these
   * words only while Shopify is really giving that discount.
   */
  sale: {
    /** Across the top of every page and in the opening logo animation. */
    headline: 'DEBUT LIMITED TIME SALE',
    /** On every product. */
    badge: 'ON SALE',
  },
  /** Footer line, followed by the support email. */
  tagline: 'For all inquiries and questions:',
  /**
   * Thin bar across the very top of every page (and extra words in the sale
   * ticker). Null hides it; the owner asked for the free-shipping line to go.
   */
  announcementBanner: null as string | null,
  /**
   * Orders at or above this amount (in cents) get free shipping. Only used to
   * show the "add $X for free shipping" bar in the cart — the actual shipping
   * rates are set in Shopify Admin → Settings → Shipping. Set to null to hide.
   */
  freeShippingThresholdCents: 7500 as number | null,
  /** Customer messages from the Support page are addressed here; also shown in the footer and menu. */
  supportEmail: 'epgearinfo@gmail.com',

  /**
   * Which products the home page shows, by Shopify "handle" — the last part
   * of a product's web address (/products/<handle>). If a handle stops
   * existing or sells out, the page simply picks another product from the same category.
   */
  home: {
    /**
     * The two floating boxes above "Season 1", labelled ELBOW WRAPS and
     * WRIST WRAPS. Each starts on this design (kept even when sold out), then
     * moves on to the category's next design every time the light sweeps
     * across it, round and round. Its SHOP NOW button opens the category. "hercules" is the Majestic Shine
     * elbow wrap, "wrist-wraps" the Cherry on Top wrist wrap (the owner's
     * concept). Each box's label, frame and button take its colour: silver
     * for Majestic Shine's black-and-white art, cherry red for Cherry on Top.
     */
    heroElbow: 'hercules',
    heroElbowColour: '#d3d6dd',
    heroWrist: 'wrist-wraps',
    heroWristColour: '#e0384f',
    /**
     * Photos for the three "Pick your gear" panels. "midnight-assassin" is
     * Knights Demise, "hellbound" is Blast Off, "creed-copy" is Komodo Dragon.
     */
    strapsPanel: 'midnight-assassin',
    wrapsPanel: 'hellbound',
    elbowPanel: 'creed-copy',
  },
};
