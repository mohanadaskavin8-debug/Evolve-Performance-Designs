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
  ShopSale,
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

/**
 * The preview shows the store-wide sale as it will look once the owner turns
 * it on in Shopify (an automatic "Amount off order" discount, see README).
 */
const PREVIEW_SALE: ShopSale = { active: true, percentOff: 20, title: 'Debut Limited Time Sale' };

const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const emptyCart = (): ShopCart => ({
  id: null,
  checkoutUrl: null,
  totalQuantity: 0,
  subtotalInCents: 0,
  totalInCents: 0,
  lines: [],
  discountCodes: [],
  automaticDiscounts: [],
  codeDiscountInCents: 0,
});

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

// ── Pretend rewards account (Claude preview only) ──

const PROGRAM = { pointsPerDollar: 1, freeItemPoints: 250 };
const SIGNED_IN_KEY = 'ep_preview_signed_in';
const LEDGER_KEY = 'ep_preview_rewards';

type PreviewReward = {
  code: string;
  points: number;
  productTitle: string;
  variantTitle: string | null;
  valueCents: number;
  createdAt: string;
  variantId: string;
};

/** A few made-up orders so the account page has something to show. */
const DEMO_ORDERS = [
  { id: 'demo-5', name: '#1005', processedAt: '2026-12-18T15:20:00Z', points: 24, status: 'pending' as const },
  { id: 'demo-4', name: '#1004', processedAt: '2026-12-09T18:05:00Z', points: 54, status: 'earned' as const },
  { id: 'demo-3', name: '#1003', processedAt: '2026-11-27T12:40:00Z', points: 84, status: 'earned' as const },
  { id: 'demo-2', name: '#1002', processedAt: '2026-11-02T09:15:00Z', points: 109, status: 'earned' as const },
  { id: 'demo-1', name: '#1001', processedAt: '2026-10-14T20:30:00Z', points: 29, status: 'earned' as const },
];

function previewSignedIn(): boolean {
  const flag = (window as { __epPreviewSignedIn?: boolean }).__epPreviewSignedIn;
  if (typeof flag === 'boolean') return flag;
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}

let memoryLedger: { spent: number; rewards: PreviewReward[] } = { spent: 0, rewards: [] };

function rewardLedger(): { spent: number; rewards: PreviewReward[] } {
  try {
    const saved = localStorage.getItem(LEDGER_KEY);
    if (saved) return JSON.parse(saved);
  } catch {
    // no storage in this viewer
  }
  return memoryLedger;
}

function saveRewardLedger(ledger: { spent: number; rewards: PreviewReward[] }) {
  memoryLedger = ledger;
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
  } catch {
    // no storage in this viewer
  }
}

function demoCustomer() {
  const ledger = rewardLedger();
  const earned = DEMO_ORDERS.filter((o) => o.status === 'earned').reduce((n, o) => n + o.points, 0);
  const pending = DEMO_ORDERS.filter((o) => o.status === 'pending').reduce((n, o) => n + o.points, 0);
  const available = Math.max(0, earned - ledger.spent);
  return {
    firstName: 'Alex',
    email: 'alex@example.com',
    points: {
      earned,
      pending,
      spent: ledger.spent,
      available,
      freeItemPoints: PROGRAM.freeItemPoints,
      toNextReward: Math.max(0, PROGRAM.freeItemPoints - available),
    },
    orders: DEMO_ORDERS,
    rewards: ledger.rewards.map(({ variantId: _omit, ...shown }) => shown),
  };
}

export async function installMockShop(): Promise<void> {
  const realFetch = window.fetch.bind(window);
  const snap = (await (await realFetch('snapshot.json')).json()) as Snapshot;

  const variants = new Map<string, { product: ShopProduct; variant: Variant }>();
  for (const product of snap.products.products) {
    for (const variant of product.variants) variants.set(variant.id, { product, variant });
  }

  /**
   * Works out the cart's money the way Shopify does: a free-item code takes
   * one unit of its item off (other lines pay full price), then the sale
   * takes its percentage off what's left of the order.
   */
  const price = (next: ShopCart): ShopCart => {
    const codes = next.discountCodes ?? [];
    const freeVariants = new Map(rewardLedger().rewards.map((r) => [r.code, r.variantId]));
    const lines = next.lines.map((l) => {
      const original = l.quantity * l.priceInCents;
      const free = codes.some((d) => freeVariants.get(d.code) === l.merchandiseId);
      return {
        ...l,
        originalLineTotalInCents: original,
        lineTotalInCents: free ? original - l.priceInCents : original,
        automaticDiscountInCents: 0,
      };
    });
    const subtotalInCents = lines.reduce((n, l) => n + l.lineTotalInCents, 0);
    const saleInCents = Math.round((subtotalInCents * (PREVIEW_SALE.percentOff ?? 0)) / 100);
    return {
      ...next,
      lines,
      discountCodes: codes.map((d) => ({
        code: d.code,
        applicable: lines.some((l) => freeVariants.get(d.code) === l.merchandiseId),
      })),
      totalQuantity: lines.reduce((n, l) => n + l.quantity, 0),
      subtotalInCents,
      totalInCents: subtotalInCents - saleInCents,
      automaticDiscounts: saleInCents > 0 ? [{ title: PREVIEW_SALE.title ?? 'Sale', amountInCents: saleInCents }] : [],
      codeDiscountInCents: lines.reduce((n, l) => n + l.originalLineTotalInCents - l.lineTotalInCents, 0),
    };
  };

  const saved = loadCart();
  // Carts saved by an older preview lack the newer money fields: work them out again.
  let cart = saved ? price({ ...emptyCart(), ...saved }) : null;
  let nextLine = 1 + Math.max(0, ...(cart?.lines.map((l) => Number(l.id.split('-').pop()) || 0) ?? []));

  const commit = (next: ShopCart) => {
    cart = price(next);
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

    if (method === 'GET' && path === 'sale') return reply(PREVIEW_SALE);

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
              originalLineTotalInCents: quantity * found.variant.priceInCents,
              automaticDiscountInCents: 0,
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

  // ── Pretend rewards account ──
  function handleAccount(method: string, path: string, body: Record<string, unknown>): Response {
    if (method === 'GET' && path === 'me') {
      return reply({ enabled: true, program: PROGRAM, customer: previewSignedIn() ? demoCustomer() : null });
    }
    if (method === 'POST' && path === 'rewards/redeem') {
      if (!previewSignedIn()) return reply({ error: 'Please sign in first' }, 401);
      if (demoCustomer().points.available < PROGRAM.freeItemPoints) {
        return reply({ error: `You need ${PROGRAM.freeItemPoints} points for a free item` }, 400);
      }
      const found = variants.get(String(body.variantId));
      if (!found || !found.variant.availableForSale) return reply({ error: 'That size is sold out' }, 400);
      const ledger = rewardLedger();
      const reward = {
        code: `EPFREE-DEMO-${String(ledger.rewards.length + 1).padStart(4, '0')}`,
        points: PROGRAM.freeItemPoints,
        productTitle: found.product.title,
        variantTitle: found.variant.title === 'Default Title' ? null : found.variant.title,
        valueCents: found.variant.priceInCents,
        createdAt: new Date().toISOString(),
        variantId: found.variant.id,
      };
      saveRewardLedger({ spent: ledger.spent + PROGRAM.freeItemPoints, rewards: [...ledger.rewards, reward] });
      // Add the item like "Add to cart" does, then apply the code.
      handle('POST', 'cart/lines/add', new URLSearchParams(), {
        cartId: body.cartId,
        variantId: found.variant.id,
        quantity: 1,
      });
      const withItem = cart!;
      commit({ ...withItem, discountCodes: [...withItem.discountCodes, { code: reward.code, applicable: true }] });
      const { variantId: _omit, ...shown } = reward;
      return reply({ reward: shown, cart });
    }
    return reply({ error: 'Not available in this preview' }, 404);
  }

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, 'http://preview.local/');
    const shopAt = url.pathname.indexOf('/api/shop/');
    const accountAt = url.pathname.indexOf('/api/account/');
    if (shopAt < 0 && accountAt < 0) return realFetch(input, init);
    const method = (init?.method ?? 'GET').toUpperCase();
    let body: Record<string, unknown> = {};
    try {
      body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    } catch {
      // not JSON: leave empty
    }
    if (accountAt >= 0) return handleAccount(method, url.pathname.slice(accountAt + '/api/account/'.length), body);
    return handle(method, url.pathname.slice(shopAt + '/api/shop/'.length), url.searchParams, body);
  };
}
