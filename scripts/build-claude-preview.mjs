/**
 * Builds a copy of the storefront that can be published as a private page
 * inside Claude, so the site can be scrolled and clicked through there.
 * Run with `pnpm run build:claude-preview` while `pnpm dev` is running
 * (it reads the products through the local API).
 *
 * Pages inside Claude can't reach Shopify, so this saves a snapshot:
 *   - every product, collection and size from the local API → snapshot.json
 *   - every product photo, downloaded once → img/
 * The page then answers the site's /api/shop/* requests from that snapshot
 * (src/preview/mockShop.ts) and keeps a pretend cart; checkout and the
 * support form's email are switched off. The real site is unaffected.
 *
 * Output: artifacts/storefront/dist/claude-preview/
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const storefront = path.join(root, "artifacts", "storefront");
const out = path.join(storefront, "dist", "claude-preview");
const api = (process.env.PREVIEW_API_URL ?? "http://localhost:8080").replace(/\/$/, "") + "/api/shop";
const PHOTO_WIDTH = 1000;

async function getJson(p) {
  const res = await fetch(api + p);
  if (!res.ok) throw new Error(`${api + p} answered ${res.status}. Is \`pnpm dev\` running with the Shopify settings?`);
  return res.json();
}

// ── 1. Snapshot the store ─────────────────────────────────────────────────────
console.log(`Reading products from ${api}`);
const products = await getJson("/products?limit=50");
const featured = await getJson("/products/featured");
const details = {};
for (const p of products.products) details[p.handle] = await getJson(`/products/${encodeURIComponent(p.handle)}`);
const collections = await getJson("/collections");
const collectionDetails = {};
for (const c of collections)
  collectionDetails[c.handle] = await getJson(`/collections/${encodeURIComponent(c.handle)}`);
const snapshot = { savedAt: new Date().toISOString(), products, featured, details, collections, collectionDetails };
console.log(`  ${products.products.length} products, ${collections.length} collections`);

// ── 2. Build the site in preview mode ─────────────────────────────────────────
const pnpm = process.env.npm_execpath ? [process.execPath, process.env.npm_execpath] : ["pnpm"];
const build = spawnSync(
  pnpm[0],
  [...pnpm.slice(1), "--filter", "@workspace/storefront", "exec", "vite", "build", "--outDir", out, "--emptyOutDir"],
  { cwd: root, stdio: "inherit", env: { ...process.env, VITE_CLAUDE_PREVIEW: "1", BASE_PATH: "./" } },
);
if (build.status !== 0) throw new Error("Storefront build failed");

// ── 3. Download every Shopify photo and point the snapshot at the copies ─────
await mkdir(path.join(out, "img"), { recursive: true });
const saved = new Map();
const isShopifyPhoto = (v) => typeof v === "string" && /^https:\/\/cdn\.shopify\.com\//.test(v);

async function localCopy(url) {
  if (!saved.has(url)) {
    saved.set(
      url,
      (async () => {
        const u = new URL(url);
        u.searchParams.set("width", String(PHOTO_WIDTH));
        const res = await fetch(u, { headers: { accept: "image/webp,image/jpeg;q=0.9" } });
        if (!res.ok) throw new Error(`Photo download failed (${res.status}): ${url}`);
        const ext = (res.headers.get("content-type") ?? "").includes("webp") ? "webp" : "jpg";
        const name = `img/${createHash("sha1").update(url).digest("hex").slice(0, 12)}.${ext}`;
        await writeFile(path.join(out, name), Buffer.from(await res.arrayBuffer()));
        return name;
      })(),
    );
  }
  return saved.get(url);
}

async function rewrite(value) {
  if (isShopifyPhoto(value)) return localCopy(value);
  if (Array.isArray(value)) return Promise.all(value.map(rewrite));
  if (value && typeof value === "object") {
    const entries = await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await rewrite(v)]));
    return Object.fromEntries(entries);
  }
  if (typeof value === "string" && value.includes("cdn.shopify.com")) {
    // Photos inside description HTML: Claude pages can't load outside images.
    return value.replace(/<img\b[^>]*>/gi, "");
  }
  return value;
}

const local = await rewrite(snapshot);
await writeFile(path.join(out, "snapshot.json"), JSON.stringify(local));
console.log(`  ${saved.size} photos saved`);

// ── 4. Page title and search description for Claude ──────────────────────────
const indexPath = path.join(out, "index.html");
let html = await readFile(indexPath, "utf8");
html = html.replace(
  /<title>[^<]*<\/title>/,
  '<title>EP GEAR site preview</title>\n    <meta name="claude:search" content="A clickable preview of the EP GEAR online store and its Season 1 limited edition drop of lifting straps, wrist wraps and elbow wraps covered in anime-inspired art. Browse the home page, the three category pages, product pages with sizes and photos where the background takes on the colour of each design, a working practice cart, an EP GEAR Rewards page with a pretend signed-in account (points from orders, a progress bar and a free item picker that adds the item to the cart at no cost), help and policy pages. Dark purple night design with pink, aqua and gold neon accents. Checkout and Buy now are switched off in this preview." />',
);
await writeFile(indexPath, html);
console.log(`\nDone: ${path.relative(root, out)}`);
