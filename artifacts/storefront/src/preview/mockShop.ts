/**
 * Claude preview only (see src/lib/preview.ts). Answers the storefront's
 * /api/shop/* requests from snapshot.json, a copy of the Shopify store saved
 * beside the page, and keeps a pretend cart in this browser. Nothing here is
 * part of the real site.
 */
import type {
  ShopCart,
  ShopCartLine,
  ShopCollection,
  ShopCollectionDetail,
  ShopProduct,
  ShopProductDetail,
  ShopProductList,
} from '@workspace/api-client-react';

type Snapshot = {
  products: ShopProductList;
  featured: ShopProduct[];
  details: Record<string, ShopProductDetail>;
  collections: ShopCollection[];
  collectionDetails: Record<string, ShopCollectionDetail>;
};

type Variant = ShopProduct['variants'][number];

const CART_KEY = 'ep_preview_cart';
/** Any non-empty value keeps the Checkout button enabled; Cart.tsx shows a note instead of leaving. */
const PREVIEW_CHECKOUT_URL = 'preview:checkout';

const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const emptyCart = (): ShopCart => ({ id: null, checkoutUrl: null, totalQuantity: 0, subtotalInCents: 0, lines: [] });

function loadCart(): ShopCart | null {
  try {
    const saved = localStorage.getItem(CART_KEY);
    return saved ? (JSON.parse(saved) as ShopCart) : null;
  } catch {
    return null;
  }
}

function saveCart(cart: ShopCart | null) {
  try {
    if (cart) localStorage.setItem(CART_KEY, JSON.stringify(cart));
    else localStorage.removeItem(CART_KEY);
  } catch {
    // No storage in this viewer: the cart lasts until the page is closed.
  }
}

export async function installMockShop(): Promise<void> {
  const realFetch = window.fetch.bind(window);
  const snap = (await (await realFetch('snapshot.json')).json()) as Snapshot;

  const variants = new Map<string, { product: ShopProduct; variant: Variant }>();
  for (const product of snap.products.products) {
    for (const variant of product.variants) variants.set(variant.id, { product, variant });
  }

  let cart = loadCart();
  let nextLine = 1 + Math.max(0, ...(cart?.lines.map((l) => Number(l.id.split('-').pop()) || 0) ?? []));

  const commit = (next: ShopCart) => {
    next.totalQuantity = next.lines.reduce((n, l) => n + l.quantity, 0);
    next.subtotalInCents = next.lines.reduce((n, l) => n + l.lineTotalInCents, 0);
    cart = next;
    saveCart(cart);
    return reply(cart);
  };

  const cartFor = (cartId: string | null | undefined) => (cart && cart.id === cartId ? cart : null);

  function handle(method: string, path: string, query: URLSearchParams, body: Record<string, unknown>): Response {
    // ── Products and collections (read-only snapshot) ──
    if (method === 'GET' && path === 'products') {
      const collection = query.get('collection');
      if (collection) return reply({ products: snap.collectionDetails[collection]?.products ?? [] });
      return reply(snap.products);
    }
    if (method === 'GET' && path === 'products/featured') return reply(snap.featured);
    if (method === 'GET' && path.startsWith('products/')) {
      const product = snap.details[decodeURIComponent(path.slice('products/'.length))];
      return product ? reply(product) : reply({ error: 'Product not found' }, 404);
    }
    if (method === 'GET' && path === 'collections') return reply(snap.collections);
    if (method === 'GET' && path.startsWith('collections/')) {
      const collection = snap.collectionDetails[decodeURIComponent(path.slice('collections/'.length))];
      return collection ? reply(collection) : reply({ error: 'Collection not found' }, 404);
    }

    // ── Pretend cart ──
    if (method === 'GET' && path === 'cart') return reply(cartFor(query.get('cartId')) ?? emptyCart());

    if (method === 'POST' && path === 'cart/lines/add') {
      const found = variants.get(String(body.variantId));
      if (!found) return reply({ error: 'That design is no longer available' }, 404);
      if (!found.variant.availableForSale) return reply({ error: 'That size is sold out' }, 422);
      const quantity = Math.max(1, Number(body.quantity) || 1);
      const current = cartFor(body.cartId as string | null) ?? {
        ...emptyCart(),
        id: `preview-cart-${Date.now()}`,
        checkoutUrl: PREVIEW_CHECKOUT_URL,
      };
      const existing = current.lines.find((l) => l.merchandiseId === found.variant.id);
      const lines: ShopCartLine[] = existing
        ? current.lines.map((l) =>
            l === existing
              ? { ...l, quantity: l.quantity + quantity, lineTotalInCents: (l.quantity + quantity) * l.priceInCents }
              : l,
          )
        : [
            ...current.lines,
            {
              id: `preview-line-${nextLine++}`,
              quantity,
              merchandiseId: found.variant.id,
              productTitle: found.product.title,
              productHandle: found.product.handle,
              variantTitle: found.variant.title,
              priceInCents: found.variant.priceInCents,
              lineTotalInCents: quantity * found.variant.priceInCents,
              imageUrl: found.product.imageUrl ?? null,
            },
          ];
      return commit({ ...current, lines });
    }

    if (method === 'POST' && (path === 'cart/lines/update' || path === 'cart/lines/remove')) {
      const current = cartFor(body.cartId as string);
      if (!current) return reply(emptyCart());
      const quantity = path === 'cart/lines/remove' ? 0 : Math.max(0, Number(body.quantity) || 0);
      const lines = current.lines
        .map((l) => (l.id === body.lineId ? { ...l, quantity, lineTotalInCents: quantity * l.priceInCents } : l))
        .filter((l) => l.quantity > 0);
      return commit({ ...current, lines });
    }

    return reply({ error: 'Not available in this preview' }, 404);
  }

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, 'http://preview.local/');
    const at = url.pathname.indexOf('/api/shop/');
    if (at < 0) return realFetch(input, init);
    const method = (init?.method ?? 'GET').toUpperCase();
    let body: Record<string, unknown> = {};
    try {
      body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    } catch {
      // not JSON: leave empty
    }
    return handle(method, url.pathname.slice(at + '/api/shop/'.length), url.searchParams, body);
  };
}
