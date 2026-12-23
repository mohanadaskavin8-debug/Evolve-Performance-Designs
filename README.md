# EP GEAR

E-commerce storefront for **EP GEAR**: lifting straps, wrist wraps and elbow straps covered in original anime-inspired art, sold as a limited "Szn 1.0" drop. (The repo keeps its old "Evolve Performance" name; the business is EP GEAR.) **Shopify is the system of record** — the owner manages products, inventory, orders, discounts and shipping in Shopify Admin; Shopify's hosted checkout handles payment, shipping and taxes. The custom storefront has its own "Neon night" design and reads Shopify data server-side.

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
- A type error stops the build, so the previous version stays live until it is fixed.

### One-time Vercel setup

1. On vercel.com: **Add New → Project** → import the GitHub repo `mohanadaskavin8-debug/Evolve-Performance-Designs`.
2. Leave **Framework Preset** on "Other" and don't override the build/install commands — `vercel.json` sets them.
3. Add the two environment variables above (all environments), then **Deploy**.
4. Optional: **Settings → Domains** to attach the store's own domain, then update the domain's DNS as Vercel instructs.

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
- No database, no email service, no user accounts

## Where things live

- `artifacts/storefront` — customer storefront: home ("Szn 1.0" hero with two floating boxes, one slow scrolling row of every design, perks, "Pick your gear" panels for the three categories, newest designs) → `/category/:slug` lists that category's designs → `/products/:handle` product detail; plus all designs (`/products?type=`), collections, cart, support and content pages
- `artifacts/storefront/src/index.css` — Neon night colours, fonts, buttons and animations (one place to restyle)
- `artifacts/storefront/src/content/site.ts` — business name, announcement bar text, support email, free-shipping amount for the cart bar, and which products the home page shows (by handle)
- `artifacts/storefront/src/content/pages.ts` — FAQ, shipping/returns/privacy/terms, about, story (served at `/pages/:key`)
- `artifacts/api-server` — Express API (`/api`): `/healthz` and `/shop/*` (Shopify proxy)
- `artifacts/api-server/src/vercel.ts` — Vercel function entry point; `src/index.ts` is the local dev server
- `artifacts/api-server/src/lib/shopifyStorefrontClient.ts` — the ONLY module that talks to Shopify; env-based config, fails loudly (503) when unconfigured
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
- **Featured products** = Shopify tag `featured` (fallback: 4 newest). **Theme** = first non-"featured" tag.

## Product

- Business name is **EP GEAR**, always in capitals (not "Evolve Performance"). Copy is sentence case and plain English, except the owner's own hero wording ("Szn 1.0", "One-time Limited Edition Drop"). The footer has no big outlined name at the bottom (the owner asked for it to be removed).
- Design ("Neon night"): deep purple night `#120C2B`, plum panels, sakura pink `#FF4FA3` for main actions, aqua `#3FE6E0` for secondary, gold `#FFB23E` for prices. Headings use Dela Gothic One, body text Zen Kaku Gothic New — both self-hosted via `@fontsource` (Latin subsets only). The vertical 限界を超えて ("beyond limits") decoration is an SVG (`KanjiMark.tsx`), so no Japanese font is downloaded.
- Motion: letter-by-letter rising headings, a hero with two "cinematic" floating boxes (one elbow strap, one wrist wrap; they fly in out of a blur, bob gently out of step, glow in their photo's colour, catch a sweep of light and follow the mouse; picks in `site.ts`, each opens its category), one slow scrolling row mixing all three kinds of gear (pauses on hover; the owner found three rows too busy), cards that lift and glow in a colour sampled from their own photo (`src/lib/tint.ts`), and a quick "Add to cart" size picker that slides up on card hover (desktop only; phones tap through to the product page). All motion is switched off for reduced-motion users.
- Every photo box takes its photo's exact shape, so photos fill their boxes with nothing cut off and no empty bands. Every product has a tall 4:5 "rolled up" main photo and a wide 16:9 "laid flat" second photo. Shapes come from the API (`imageAspectRatio`/`secondaryImageAspectRatio`; `photoAspect` in `src/lib/shop.ts`) or are measured in the browser (`useImageAspect` in `src/lib/photo.ts`, for gallery and cart photos). `photoFor` picks the photo that suits a spot: hero boxes, the scrolling row and product cards use the tall shot; the three "Pick your gear" panels use the wide one. The product gallery frame changes shape with each photo; product cards only swap to the second photo on hover when it has the same shape, otherwise they zoom in a little. `ProductPhoto.tsx` still falls back to `object-contain` over a blurred copy when a shape is unknown. Images are requested at a smaller size from Shopify's CDN (`?width=`).
- Product page: the whole page background takes on the colour of the product's photo and glides to the next colour when you open another design (`usePageTheme` in `src/lib/pageTheme.ts`, drawn by `PageThemeLayer` in `AppShell.tsx`); photo gallery (swipe on phones), size pills, quantity, **Add to cart**, **Buy now**, shipping/returns details, more designs from the same category, and on phones a sticky bar with both buttons once the main ones have scrolled away. **Buy now** (`useBuyNow` in `src/lib/cart.tsx`) puts just that item in a separate new Shopify cart and goes straight to Shopify checkout; the shopper's own cart is left untouched.
- Cart: free-shipping progress bar (amount from `site.ts`, keep it in line with Shopify's shipping settings), quantity and remove per item, then **Checkout** hands off to Shopify.
- Returns are all sales final except damaged, defective, incorrect items and non-excludable legal rights; that copy is in `src/content/pages.ts`.
- Three categories: Lifting straps (aqua), Wrist wraps (pink) and Elbow straps (gold, `/category/elbow-straps`). Product categorization reads Shopify **Product type** first, then Shopify's taxonomy **Category** field. `Elbow Supports` maps to Elbow straps, `Weight Lifting Wrist Wraps` to Wrist wraps and `Weight Lifting Straps` to Lifting straps. Untyped products fall back to name matching and then Wrist Wraps. Logic lives in `artifacts/storefront/src/lib/categories.ts`.
- Storefront plays a ~2.5s cinematic logo intro on every full page load (`src/components/SiteIntro.tsx`); append `?intro=0` to skip it — tests and screenshots should do this. It auto-skips for users with reduced-motion enabled.
- Store owner works in Shopify Admin (`https://admin.shopify.com/store/ep-23446707`); the store is pre-launch and password-protected until launched.

## User preferences

- The owner is non-technical: explain things in plain language, avoid jargon.

## Gotchas

- After editing `lib/api-spec/openapi.yaml`, always run `pnpm --filter @workspace/api-spec run codegen` (regenerates hooks + zod, patches Zod v4 calls to v3, then typechecks libs).
- Cart GIDs contain `?key=…` — pass cart ids in query params/POST bodies only, never as path params.
- A stale/expired cart id must return the empty-cart shape (`id: null`), and the client clears localStorage when it sees it.
- Shopify "Online Store channel is locked" or 401/403 from the Storefront API ⇒ bad/missing token (or store not accessible), not a code bug. Products visible in Shopify Admin but missing from the API ⇒ not published to the headless/custom app's sales channel.
- Don't query `quantityAvailable`: it needs an extra token scope and fails the whole query without it; `availableForSale` is enough.
- Shopify keeps a product's original handle when its title is renamed, so handles can be misleading (e.g. strap "Akira Nights" has handle `night-ops`, wrist wrap "VC Drift" is `soccer`, "Vulcan's Grip" is `elemental-force-copy`). Several names are used twice: "Kill Cam" (`rio-brazilia` strap, `tokyo-drift` wrap), "Rio de Janeiro" (`warfare` strap, `lightning-fury` wrap) and "Hercules" (`blaze-in-strength` wrap, `hercules` elbow strap). Many elbow straps were made by copying other products, so their handles name a different design (e.g. Komodo Dragon is `creed-copy`, Royal Pegasus is `crimson-reaper-copy`). The home page picks in `site.ts` are handles, and sold-out products are skipped automatically.
- Vercel routes `/api/*` to the function as `/api?__ep_path=<sub-path>`; `src/vercel.ts` restores the real URL before Express sees it (covered by `src/vercel.test.ts`).
