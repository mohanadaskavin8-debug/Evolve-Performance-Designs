# EP GEAR

E-commerce storefront for **EP GEAR**: lifting straps, wrist wraps and elbow wraps covered in original anime-inspired art, sold as a limited "Season 1" drop. (The repo keeps its old "Evolve Performance" name; the business is EP GEAR.) **Shopify is the system of record** — the owner manages products, inventory, orders, discounts and shipping in Shopify Admin; Shopify's hosted checkout handles payment, shipping and taxes. The custom storefront has its own "Neon night" design and reads Shopify data server-side.

**Hosting:** Vercel (static site + one serverless function). **Development:** Claude Code. There is no database and nothing runs on Replit any more.

## Hosting on Vercel

- Vercel builds straight from GitHub: every push to `main` updates the live site; every other branch gets its own preview link.
- `vercel.json` pins pnpm and runs `pnpm run build:vercel` → `scripts/vercel-build.mjs`, which typechecks, then writes Vercel's [Build Output API](https://vercel.com/docs/build-output-api/v3) folder `.vercel/output/`:
  - `static/` — the storefront (Vite build)
  - `functions/api.func/` — the Express API bundled into one file; serves every `/api/*` request
  - `config.json` — routing: `/api/*` → function, real files as-is, everything else → `index.html` (single-page app)
- Required environment variables (Vercel → Project → Settings → Environment Variables):
  - `SHOPIFY_STORE_DOMAIN` = `ep-23446707.myshopify.com`
  - `SHOPIFY_STOREFRONT_ACCESS_TOKEN` = the Storefront API token from the store's headless/custom app
- Rewards and sign-in also need these (until they are set, the site simply hides sign-in and points). See "Rewards setup" below.
  - `SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID` = Client ID from the Headless channel's Customer Account API settings
  - `SESSION_SECRET` = any random text of 32+ characters (a password generator is fine); it locks the sign-in cookie
  - `SHOPIFY_ADMIN_CLIENT_ID` and `SHOPIFY_ADMIN_CLIENT_SECRET` = the "EP GEAR Rewards" app from Shopify's Dev Dashboard
  - Optional: `SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET` (only if the Customer Account API client type is set to Confidential), `SHOPIFY_ADMIN_ACCESS_TOKEN` (an older permanent `shpat_` token, instead of the Dev Dashboard ID and secret), `PUBLIC_SITE_URL` (forces the site address used for sign-in; normally worked out automatically)
- A type error stops the build, so the previous version stays live until it is fixed.

### One-time Vercel setup

1. On vercel.com: **Add New → Project** → import the GitHub repo `mohanadaskavin8-debug/Evolve-Performance-Designs`.
2. Leave **Framework Preset** on "Other" and don't override the build/install commands — `vercel.json` sets them.
3. Add the two environment variables above (all environments), then **Deploy**.
4. Optional: **Settings → Domains** to attach the store's own domain, then update the domain's DNS as Vercel instructs.

### Rewards setup (one time, after the site is live)

EP GEAR Rewards: $1 spent = 1 point, 250 points = one free item. Shoppers sign in with Shopify's customer accounts (a 6-digit code by email, no password).

1. **Customer accounts.** Shopify Admin → **Settings → Customer accounts** → choose the new **Customer accounts** (not legacy) → Save. The "Show sign-in links" switch only affects Shopify's own theme and checkout; our site has its own Sign in link.
2. **Sign-in app.** Shopify Admin → **Sales channels → Headless** → the storefront → **Customer Account API settings**:
   - Client type: **Public**
   - Callback URI: `https://<site address>/api/account/callback`
   - JavaScript origin: `https://<site address>`
   - Logout URI: `https://<site address>/account`
   - Copy the **Client ID** into Vercel as `SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID`.
   - Every address people sign in on needs its own three entries (for example both the `vercel.app` address and the store's own domain). Shopify needs https, so sign-in can't be tried on `localhost`.
3. **Rewards app** (saves points and makes the free-item codes). Shopify Admin → **Settings → Apps → Develop apps / Dev Dashboard** → **Create app**, name it "EP GEAR Rewards":
   - In the app version, set access scopes `read_customers`, `write_customers`, `write_discounts`, then release the version.
   - **Settings → Access requests → Protected customer data**: request access to customer **name** and **email** (Shopify refuses customer requests without it).
   - Install the app on the store, then copy its **Client ID** and **Client secret** into Vercel as `SHOPIFY_ADMIN_CLIENT_ID` and `SHOPIFY_ADMIN_CLIENT_SECRET`.
4. In Vercel add `SESSION_SECRET` too, then **Redeploy**. Sign in on the live site and open **Rewards** to check.

### Running a sale (e.g. the debut 10% off)

The sale is switched on and off in Shopify; the site follows by itself. While Shopify is really giving the discount, the site shows **DEBUT LIMITED TIME SALE** in a ticker across the top of every page with the percentage ("10% OFF EVERYTHING"), a gold price-tag symbol on every product card and **ON SALE** in bold gold letters on every product page, sale prices with the old price struck through, and the sale as its own line in the cart. When the discount ends, all of it disappears again. It takes up to about 5 minutes either way.

1. Shopify Admin → **Discounts** → **Create discount** → **Amount off order**.
2. Method: **Automatic discount**. Title: `Debut Limited Time Sale` (shoppers see the title in the cart and at checkout).
3. Value: **Percentage**, `10` (the owner's debut sale is 10%). Minimum purchase requirements: **No minimum requirements**. Eligibility: **All customers**.
4. Combinations: tick **Product discounts**, so a shopper claiming a free rewards item still gets the sale on the rest of their cart.
5. Active dates: start now; add an end date if it should stop by itself. **Save**.

To end the sale early, open the discount and **Deactivate** it. The wording ("DEBUT LIMITED TIME SALE", "ON SALE") is in `SITE.sale` in `site.ts`; the percentage always comes from Shopify. A fixed-amount discount ($ off) or one with a minimum spend doesn't count as a store-wide sale, so the site won't advertise it.

## Run & develop

- `pnpm install`
- `pnpm dev` — storefront on http://localhost:5173 and API on :8080 (Vite proxies `/api`). Append `?intro=0` to skip the logo intro.
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-server run test:unit` — API unit tests
- `pnpm run build:vercel` — the exact production build Vercel runs
- `pnpm run build:claude-preview` — with `pnpm dev` running, builds a copy of the site that can be opened as a private page inside Claude (output `artifacts/storefront/dist/claude-preview/`, publish every file in it). Claude pages can't reach Shopify, so it saves a snapshot of the products and photos, keeps a pretend cart, and switches checkout and the support email off. Re-run it after changing products to refresh the snapshot.
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- In a Claude Code cloud environment the network proxy adds the Shopify token for you. Start the dev servers with `NODE_USE_ENV_PROXY=1 SHOPIFY_STORE_DOMAIN=ep-23446707.myshopify.com SHOPIFY_STOREFRONT_ACCESS_TOKEN=proxy-injected pnpm dev`. Without `NODE_USE_ENV_PROXY=1` Node's `fetch` skips the proxy and Shopify answers 401.
- Products only load when `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_STOREFRONT_ACCESS_TOKEN` are set **and** the machine can reach `*.myshopify.com`. In a Claude Code cloud environment that means adding the token as an environment secret and allowing `*.myshopify.com` in the environment's network access. Without them every non-product page still works, but product sections can't load.

## Stack

- pnpm workspaces, Node.js 22+, TypeScript 5.9
- Storefront: React 19 + Vite 7 + Tailwind 4, wouter routing, TanStack Query, framer-motion/GSAP
- API: Express 5 (runs as a Vercel serverless function in production)
- Commerce: Shopify Storefront API (GraphQL, version pinned in `shopifyStorefrontClient.ts`)
- API codegen: Orval from `lib/api-spec/openapi.yaml` → `lib/api-client-react` hooks + `lib/api-zod`
- No database, no email service. Shopper accounts are Shopify's own customer accounts (Customer Account API); points live on the Shopify customer record

## Where things live

- `artifacts/storefront` — customer storefront: home ("Season 1" hero with two floating boxes, one slow scrolling row of every design, "COMP or ADVANCED?" cards explaining the two editions of wrist and elbow wraps, newest designs) → `/category/:slug` lists that category's designs → `/products/:handle` product detail; plus all designs (`/products?type=`), collections, cart, rewards/account (`/account`, also `/rewards`), support and content pages
- `artifacts/storefront/src/pages/Account.tsx` and `src/lib/account.ts` — EP GEAR Rewards page (sign in, points, free-item picker, order points, claimed codes) and the hooks behind it
- `artifacts/storefront/src/index.css` — Neon night colours, fonts, buttons and animations (one place to restyle)
- `artifacts/storefront/src/lib/graffiti.ts` (the brushes, the wall layout and the painting) and `src/components/GraffitiWall.tsx` (React wrapper) — the graffiti wall behind every page; `src/components/SprayLine.tsx` — the spray-paint swoosh under "SEASON 1" and section titles
- `artifacts/storefront/src/lib/sale.ts` (`useSale`, `salePrice`) and `src/components/Sale.tsx` (gold sale tag on cards, sale prices, top ticker) — the store-wide sale look; `artifacts/api-server/src/lib/sale.ts` — checks whether Shopify is running a sale (tests in `sale.test.ts`)
- `artifacts/storefront/src/content/site.ts` — business name, sale wording, footer line, announcement bar text (off for now), support email (`epgearinfo@gmail.com`), free-shipping amount for the cart bar, and which products the home page shows (by handle)
- `artifacts/storefront/src/lib/heroLettering.ts` and `src/components/BrushLettering.tsx` — the hero's ELBOW WRAPS / WRIST WRAPS / SEASON 1 lettering, traced from the owner's concept image, and COMP / ADVANCED set in the same lettering
- `artifacts/storefront/src/content/editions.ts` (the owner's COMP / ADVANCED write-ups, colours, and how a design's edition is found) and `src/components/Editions.tsx` (the home page cards, the label on product cards and the product page section)
- `artifacts/storefront/src/content/rarity.ts` — each design's rarity (Common, Uncommon, Rare, Epic, Legendary, Mythic; words and colours), by handle, shown on product pages
- `artifacts/storefront/src/content/pages.ts` — FAQ, shipping/returns/privacy/terms, about, story (served at `/pages/:key`)
- `artifacts/api-server` — Express API (`/api`): `/healthz`, `/shop/*` (Shopify proxy) and `/account/*` (sign-in and rewards)
- `artifacts/api-server/src/routes/account.ts` — sign-in (`/account/login`, `/callback`, `/logout`), points (`/account/me`) and claiming a free item (`/account/rewards/redeem`); tests in `account.test.ts`
- `artifacts/api-server/src/lib/rewards.ts` — the points rules (1 point per $1, 250 for a free item) in one place, with tests
- `artifacts/api-server/src/lib/customerAccount.ts` (shopper sign-in and orders), `shopifyAdmin.ts` (saved points, free-item codes) and `session.ts` (encrypted sign-in cookie)
- `artifacts/api-server/src/vercel.ts` — Vercel function entry point; `src/index.ts` is the local dev server
- `artifacts/api-server/src/lib/shopifyStorefrontClient.ts` — the only module that talks to Shopify's Storefront API; env-based config, fails loudly (503) when unconfigured
- `artifacts/api-server/src/routes/shop.ts` — products/collections/cart endpoints; converts money to integer cents; cart mutations are RPC-style POSTs
- `scripts/vercel-build.mjs` — production build for Vercel
- `scripts/build-claude-preview.mjs`, `artifacts/storefront/src/preview/` and `src/lib/preview.ts` — the Claude preview copy (only built when `VITE_CLAUDE_PREVIEW=1`; none of it ships on the real site)

## Architecture decisions

- **Shopify token stays server-side**: the browser never sees `SHOPIFY_STOREFRONT_ACCESS_TOKEN`; the storefront calls `/api/shop/*` only.
- **No local commerce state**: cart lives in Shopify (cart id in browser localStorage `ep_shopify_cart_id`); checkout = redirect to `cart.checkoutUrl` (Shopify hosted checkout).
- **No database**: site copy lives in `src/content/*.ts` — change the text there and push to redeploy.
- **Support form** opens the customer's own email app (`mailto:`) addressed to the support email in `site.ts`, with subject, order number and message pre-filled. Nothing is stored on our side.
- **Money is integer cents** end-to-end in the API (`priceInCents` etc.), converted server-side from Shopify's decimal amounts.
- **Product lists include sizes and a second photo**: every `ShopProduct` from `/shop/products` carries `variants` (first 20) and `secondaryImageUrl`, so cards can quick-add a size and swap photos on hover without a second request. It also carries `imageAspectRatio` and `secondaryImageAspectRatio` (width ÷ height) so frames can choose the photo that fits.
- **Sales are Shopify's automatic discounts, checked, not configured**: the Storefront API can't list discounts, so `GET /api/shop/sale` puts one item in a throwaway cart and reads the automatic percentage discount Shopify applies (`api-server/src/lib/sale.ts`). The answer is kept for 5 minutes in the function and on Vercel's CDN (`s-maxage=300`), and is "no sale" whenever Shopify can't be asked. The site computes sale prices from that percentage (`salePrice`, rounded to the cent), so it never advertises a discount checkout won't give. Carts report Shopify's own numbers: `totalInCents` (after every discount), `automaticDiscounts` (sales, by title), `codeDiscountInCents` (rewards codes) and each line's `automaticDiscountInCents`. Cart points and the free-shipping bar use `totalInCents`.
- **Featured products** = Shopify tag `featured` (fallback: 4 newest). **Theme** = first non-"featured" tag (not shown anywhere at the moment; the `COMP` / `ADVANCED` edition tags are read separately).
- **Rewards without a database**:
  - Sign-in is Shopify's Customer Account API (OAuth with PKCE, public client). Tokens live in an encrypted HttpOnly cookie (`ep_session`, AES-GCM with `SESSION_SECRET`); the browser never sees them.
  - Points = whole dollars of each paid order's subtotal (after discounts, before shipping and tax) minus refunds; cancelled orders earn nothing, unpaid ones show as "on the way".
  - Each order's points, the points spent and the claimed codes are saved in the customer's JSON metafield `ep_rewards.ledger` (Admin API), so orders keep counting even if Shopify stops listing old orders.
  - Claiming a free item reserves the points first with a compare-and-set save (`compareDigest`), so the same points can't pay twice. It then creates a single-use code worth exactly that item (fixed amount off that variant, usage limit 1), adds the item to the cart and applies the code. If the code can't be made, the points are given back.
  - Orders count for whoever's email they were placed with, so guest orders count once the shopper signs in with the same email.

## Product

- Business name is **EP GEAR**, always in capitals (not "Evolve Performance"). Next to the EP logo (header, footer) the text is just **GEAR**, because the logo already says EP (the owner's request; `logoWord` in `site.ts`). Copy is sentence case and plain English, except the owner's own wording: the hero ("Season 1") and the category names, which are title case ("Lifting Straps", "Wrist Wraps", "Elbow Wraps"; never "elbow straps"). The footer has no big outlined name at the bottom (the owner asked for it to be removed); its line is the owner's "For all inquiries and questions:" followed by the support email, epgearinfo@gmail.com (the old evolveperformance address is gone). The owner asked for the free-shipping line at the top of the page, the hero's "One-time Limited Edition Drop" line and the hero's sale sticker to be removed.
- Design ("Neon night", matched to the EP GEAR mailer bags): matte black `#0B0A0E` page, charcoal panels (`plum` in `index.css`), sakura pink `#FF4FA3` for main actions, aqua `#3FE6E0` for secondary, gold `#FFB23E` for prices. Headings use Dela Gothic One, body text Zen Kaku Gothic New, and the brush font Knewave is used for buttons, tags and the sale ticker. The hero follows the owner's concept: the box labels and "SEASON 1" (pink fading to purple with a blue 1, outlined in black at the owner's request, speed streaks either side) are not a font: they are the owner's concept lettering traced into shapes (`src/lib/heroLettering.ts`, drawn by `src/components/BrushLettering.tsx`), so they match the concept exactly; new words would need new artwork traced the same way. COMP and ADVANCED were set from letters cut out of the traced ELBOW WRAPS (E, O, P, A), with C and D made from its O, M from its W turned upside down, V from half the W and N from SEASON — all fonts self-hosted via `@fontsource` (Latin subsets only). The owner asked for the vertical Japanese lettering to be removed. Behind every page is a graffiti wall in the style of the mailer bags (the owner turned down a flat, blocky street as looking like a video game, then asked for the bag's graffiti look): neon spray-paint swooshes with overspray and drips, paint splatters, and scratchy white marker scribbles (zigzags, slashes, crosses, stars, arrows, made-up tags), thickest at the sides and kept clear behind the hero title. It is drawn by code (`src/lib/graffiti.ts`, plain 2D canvas, no WebGL) from a fixed random seed, so it looks the same on every visit. On a full page load it paints itself in (after the logo intro) and the drips run down; it then drifts gently in two layers as you scroll and dims behind content (inner pages are always dimmed). On product pages a glow in the product's colour shines through. Reduced-motion users get the finished wall with no movement. Outlined buttons have a dark backing so they stay readable over the paint. The home page has no perks row (the owner asked for it to be removed).
- Motion: letter-by-letter rising headings, a hero with two big "cinematic" floating boxes (up to 420 px wide, or 46% of the screen height on short screens; the owner asked for them bigger twice, then lined up straight: side by side, level, no tilt, floating in step and drifting together with the mouse; one elbow wrap, one wrist wrap, currently Majestic Shine and Cherry on Top from the owner's concept; they fly in out of a blur and a sweep of light crosses them every 7 seconds, and each time it does the box fades to the next design in its category, round and round, starting from the owner's pick (`showcaseLoop` in `src/lib/shop.ts`; sold-out designs are skipped; a box holds still while hovered and for reduced motion); each box is labelled with its category, **ELBOW WRAPS** / **WRIST WRAPS**, in the concept's traced lettering, and its label, frame, glow and **SHOP NOW** button take the box's colour, silver and cherry red; picks and colours in `site.ts`; SHOP NOW opens that category), one slow scrolling row mixing all three kinds of gear (pauses on hover; the owner found three rows too busy), cards that lift and glow in a colour sampled from their own photo (`src/lib/tint.ts`), and a quick "Add to cart" size picker that slides up on card hover (desktop only; phones tap through to the product page). Spray-paint swooshes paint themselves in under "SEASON 1" and the home section titles (`SprayLine.tsx`). All motion is switched off for reduced-motion users (the graffiti wall and swooshes appear finished and still).
- Every photo box takes its photo's exact shape, so photos fill their boxes with nothing cut off and no empty bands. Every product has a tall 4:5 "rolled up" main photo and a wide 16:9 "laid flat" second photo. Shapes come from the API (`imageAspectRatio`/`secondaryImageAspectRatio`; `photoAspect` in `src/lib/shop.ts`) or are measured in the browser (`useImageAspect` in `src/lib/photo.ts`, for gallery and cart photos). `photoFor` picks the photo that suits a spot: hero boxes, the scrolling row, product cards and the small photos on the edition cards use the tall shot. The product gallery frame changes shape with each photo; product cards only swap to the second photo on hover when it has the same shape, otherwise they zoom in a little. `ProductPhoto.tsx` still falls back to `object-contain` over a blurred copy when a shape is unknown. Images are requested at a smaller size from Shopify's CDN (`?width=`).
- Product page: the background's glow takes on the colour of the product's photo and glides to the next colour when you open another design (`usePageTheme` in `src/lib/pageTheme.ts`, read by `GraffitiWall.tsx`); photo gallery (swipe on phones), size pills, quantity, **Add to cart**, **Buy now**, shipping/returns details, more designs from the same category, and on phones a sticky bar with both buttons once the main ones have scrolled away. **Buy now** (`useBuyNow` in `src/lib/cart.tsx`) puts just that item in a separate new Shopify cart and goes straight to Shopify checkout; the shopper's own cart is left untouched.
- Cart: free-shipping progress bar (amount from `site.ts`, keep it in line with Shopify's shipping settings; it counts the total after discounts), quantity and remove per item, then **Checkout** hands off to Shopify. The summary lists items at full price, then the sale (by its Shopify title) and "Rewards" lines, then the total so far; free items show struck-through prices and the applied code; it also says how many points the order earns.
- Sale (the owner's "debut drop" 10% off everything, see "Running a sale"): only while Shopify's automatic discount is live, a scrolling pink-to-purple brush-letter ticker at the top of every page (in place of the announcement bar) says **DEBUT LIMITED TIME SALE** and "10% OFF EVERYTHING" (the percentage comes from Shopify; the opening animation stays just the logo, and there is no sticker on the hero, both the owner's requests); every product card has a gold price-tag symbol in its top right corner (the owner swapped the words for the symbol) and every product page says **ON SALE** in bold gold brush letters, with the sale price in gold and the old price struck through ("You save $X" on the product page); category pages show "From" sale prices; points are worked out on the sale price. The Claude preview always shows the sale (its pretend shop runs a 10% "Amount off order" sale).
- Rewards (EP GEAR Rewards): $1 = 1 point, 250 points = any one design free. The header shows **Sign in** (or the points balance once signed in), product pages say "Earn N reward points", and `/account` shows points, a progress bar, the free-item picker, points per order and claimed codes. All of it stays hidden until the rewards environment variables are set. The Claude preview has a pretend account ("Alex") instead.
- Editions: every wrist and elbow wrap is **COMP** (orange-red, firm support) or **ADVANCED** (aqua, moderate support; wrist wraps only). The owner sets it in Shopify by giving the product the tag `COMP` or `ADVANCED` (any capitals); the site follows within a few minutes. The home page section "COMP or ADVANCED?" (in place of the old "Pick your gear" panels) has one card per edition, COMP Elbow Wraps, COMP Wrist Wraps and ADVANCED Wrist Wraps, with the owner's write-ups word for word, a support meter (Firm / Moderate), the materials, a few tagged designs and a button that opens that category filtered to the edition (`/category/wrist-wraps?edition=advanced`). Category pages show All designs / COMP / ADVANCED buttons once any design there is tagged. The words COMP and ADVANCED are always shown in the hero's brush lettering (the owner's request), shaded in the edition's colour with a black outline: on the home cards, in the top left of every wrap's product card, next to the category on its product page (with that edition's write-up under the buttons) and on the category filter buttons. Untagged designs simply show no edition. The wording lives in `src/content/editions.ts`.
- Rarity: product pages show the design's rarity (for example a gem and **LEGENDARY** in orange) between its name and ON SALE. The owner groups the designs; they are listed by handle in `src/content/rarity.ts`, and designs not listed show no rarity.
- Returns are all sales final except damaged, defective, incorrect items and non-excludable legal rights; that copy is in `src/content/pages.ts`.
- Three categories: Lifting Straps (aqua), Wrist Wraps (pink) and Elbow Wraps (gold, `/category/elbow-wraps`; the old `/category/elbow-straps` address still works). Product categorization reads Shopify **Product type** first, then Shopify's taxonomy **Category** field. `Elbow Supports` maps to Elbow Wraps, `Weight Lifting Wrist Wraps` to Wrist Wraps and `Weight Lifting Straps` to Lifting Straps. Untyped products fall back to name matching and then Wrist Wraps. Logic lives in `artifacts/storefront/src/lib/categories.ts`.
- Storefront plays a ~2.5s intro on every full page load: just the EP logo spinning in out of a pink glow, no words (`src/components/SiteIntro.tsx`); append `?intro=0` to skip it — tests and screenshots should do this. It auto-skips for users with reduced-motion enabled.
- Store owner works in Shopify Admin (`https://admin.shopify.com/store/ep-23446707`); the store is pre-launch and password-protected until launched.

## User preferences

- The owner is non-technical: explain things in plain language, avoid jargon.

## Gotchas

- To see the sale look locally or in screenshots while the store has no sale running, answer `/api/shop/sale` yourself, e.g. Playwright `page.route('**/api/shop/sale', r => r.fulfill({ json: { active: true, percentOff: 10, title: 'Debut Limited Time Sale' } }))`. Don't add a switch that forces the sale on the real site: it would advertise prices checkout doesn't give.
- After editing `lib/api-spec/openapi.yaml`, always run `pnpm --filter @workspace/api-spec run codegen` (regenerates hooks + zod, patches Zod v4 calls to v3, then typechecks libs).
- Cart GIDs contain `?key=…` — pass cart ids in query params/POST bodies only, never as path params.
- A stale/expired cart id must return the empty-cart shape (`id: null`), and the client clears localStorage when it sees it.
- Shopify "Online Store channel is locked" or 401/403 from the Storefront API ⇒ bad/missing token (or store not accessible), not a code bug. Products visible in Shopify Admin but missing from the API ⇒ not published to the headless/custom app's sales channel.
- Don't query `quantityAvailable`: it needs an extra token scope and fails the whole query without it; `availableForSale` is enough.
- Shopify keeps a product's original handle when its title is renamed, so handles can be misleading (e.g. strap "Akira Nights" has handle `night-ops`, wrist wrap "VC Drift" is `soccer`, "Vulcan's Grip" is `elemental-force-copy`). Several names are used twice: "Kill Cam" (`rio-brazilia` strap, `tokyo-drift` wrap), "Rio de Janeiro" (`warfare` strap, `lightning-fury` wrap); and the elbow wrap with handle `hercules` is now called "Majestic Shine" (the wrist wrap "Hercules" is `blaze-in-strength`). Many elbow wraps were made by copying other products, so their handles name a different design (e.g. Komodo Dragon is `creed-copy`, Royal Pegasus is `crimson-reaper-copy`). The home page picks in `site.ts` are handles (Majestic Shine is `hercules`, Cherry on Top is `wrist-wraps`, Red Oni is `limitless-energy`); so is the rarity list in `rarity.ts`. Sold-out picks are skipped automatically, except in the two hero boxes, which keep the owner's pick (`pickShowcase` in `src/lib/shop.ts`); their SHOP NOW opens the category, so a sold-out pick does no harm.
- Vercel routes `/api/*` to the function as `/api?__ep_path=<sub-path>`; `src/vercel.ts` restores the real URL before Express sees it (covered by `src/vercel.test.ts`).
- Customer Account API calls must carry `Origin: https://<site address>` (a registered JavaScript origin) and a `User-Agent`, and send the access token without "Bearer". Its sign-in and GraphQL addresses are on `shopify.com` (from the store's `/.well-known/` files), not the `myshopify.com` domain.
- New Admin apps (Dev Dashboard) get 24-hour tokens via the client credentials grant; `shopifyAdmin.ts` fetches and caches them. They also need Shopify's protected customer data access, or customer queries come back "access denied".
- Changing the points rules: edit `REWARDS` in `api-server/src/lib/rewards.ts` (the site reads the numbers from `/api/account/me`) and the wording in `storefront/src/pages/Account.tsx`.
