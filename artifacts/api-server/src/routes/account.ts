/**
 * EP GEAR Rewards and customer sign-in.
 *
 *   GET  /api/account/login?returnTo=/account  → Shopify sign-in page
 *   GET  /api/account/callback                 ← Shopify sends the shopper back here
 *   GET  /api/account/logout                   → signs out here and on Shopify
 *   GET  /api/account/me                       program numbers + the shopper's points (null when signed out)
 *   POST /api/account/rewards/redeem           spend points on one free item
 *
 * The session is an encrypted HttpOnly cookie; there is no database. Points
 * earned come from the shopper's Shopify orders; points spent and claimed
 * codes live on their Shopify customer record (see shopifyAdmin.ts).
 */
import { Router, type Request, type Response } from "express";
import { logger } from "../lib/logger";
import {
  AccountConfigError,
  SignedOutError,
  authorizeUrl,
  customerAccountQuery,
  exchangeCode,
  getAccountConfig,
  getEndpoints,
  idTokenNonce,
  logoutUrl,
  refreshTokens,
  requireAccountConfig,
  type AccountConfig,
  type Endpoints,
  type Tokens,
} from "../lib/customerAccount";
import {
  LedgerConflictError,
  createFreeItemCode,
  getAdminConfig,
  readLedger,
  writeLedger,
} from "../lib/shopifyAdmin";
import {
  REWARDS,
  emptyLedger,
  mergeOrders,
  newRewardCode,
  summarizePoints,
  toCents,
  type OrderForPoints,
  type RewardEntry,
} from "../lib/rewards";
import { parseCookies, pkceChallenge, randomToken, seal, serializeCookie, unseal } from "../lib/session";
import { shopifyStorefrontRequest, ShopifyConfigError } from "../lib/shopifyStorefrontClient";
import { CART_FRAGMENT, mapCart, type GqlCart } from "./shop";

const router = Router();

const SESSION_COOKIE = "ep_session";
const ID_COOKIE = "ep_session_id";
const LOGIN_COOKIE = "ep_login";
const SESSION_DAYS = 60;

const PROGRAM = { pointsPerDollar: REWARDS.pointsPerDollar, freeItemPoints: REWARDS.freeItemPoints };

// ── Helpers ───────────────────────────────────────────────────────────────────

/** The site's own address as the shopper sees it, e.g. https://epgear.com. */
export function siteOrigin(req: Request): string {
  const fixed = (process.env.PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  const proto = String(req.headers["x-forwarded-proto"] ?? req.protocol ?? "https").split(",")[0]!.trim();
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0]!.trim();
  return `${proto}://${host}`;
}

const isSecure = (req: Request) => siteOrigin(req).startsWith("https://");

/** Only same-site paths like "/account", never another website. */
export function safeReturnTo(raw: unknown): string {
  const value = typeof raw === "string" ? raw : "";
  return /^\/(?![/\\])[^\s]*$/.test(value) && !value.startsWith("/api/") ? value : "/account";
}

function setCookie(res: Response, req: Request, name: string, value: string, maxAge: number) {
  res.append("Set-Cookie", serializeCookie(name, value, { maxAge, secure: isSecure(req) }));
}

function clearSession(res: Response, req: Request) {
  setCookie(res, req, SESSION_COOKIE, "", 0);
  setCookie(res, req, ID_COOKIE, "", 0);
}

function saveSession(res: Response, req: Request, config: AccountConfig, tokens: Tokens) {
  const { idToken, ...rest } = tokens;
  const maxAge = SESSION_DAYS * 24 * 3600;
  setCookie(res, req, SESSION_COOKIE, seal(rest, config.sessionSecret), maxAge);
  // Kept apart because it is only needed to sign out of Shopify, and cookies have a size limit.
  if (idToken) setCookie(res, req, ID_COOKIE, seal(idToken, config.sessionSecret), maxAge);
}

function readSession(req: Request, config: AccountConfig): Tokens | null {
  const cookies = parseCookies(req.headers.cookie);
  const tokens = unseal<Omit<Tokens, "idToken">>(cookies[SESSION_COOKIE], config.sessionSecret);
  if (!tokens?.accessToken) return null;
  return { ...tokens, idToken: unseal<string>(cookies[ID_COOKIE], config.sessionSecret) };
}

/**
 * Runs `work` with a working access token, refreshing it first when it is
 * about to expire (and saving the new one). Signed-out → null.
 */
async function withCustomer<T>(
  req: Request,
  res: Response,
  config: AccountConfig,
  work: (endpoints: Endpoints, session: { accessToken: string; origin: string }) => Promise<T>,
): Promise<T | null> {
  let tokens = readSession(req, config);
  if (!tokens) return null;
  const endpoints = await getEndpoints(config.shopDomain);
  try {
    if (tokens.expiresAt - 120_000 < Date.now()) {
      tokens = await refreshTokens(endpoints, config, tokens, siteOrigin(req));
      saveSession(res, req, config, tokens);
    }
    return await work(endpoints, { accessToken: tokens.accessToken, origin: siteOrigin(req) });
  } catch (err) {
    if (err instanceof SignedOutError) {
      clearSession(res, req);
      return null;
    }
    throw err;
  }
}

type GqlMoney = { amount: string } | null;
type GqlOrder = {
  id: string;
  name: string;
  processedAt: string;
  financialStatus: string | null;
  cancelledAt: string | null;
  subtotal: GqlMoney;
  totalRefunded: GqlMoney;
};
type CustomerData = {
  customer: {
    id: string;
    firstName: string | null;
    emailAddress: { emailAddress: string | null } | null;
    orders: { nodes: GqlOrder[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
  };
};

const CUSTOMER_QUERY = /* GraphQL */ `
  query Customer($after: String) {
    customer {
      id
      firstName
      emailAddress { emailAddress }
      orders(first: 100, after: $after, sortKey: PROCESSED_AT, reverse: true) {
        nodes {
          id
          name
          processedAt
          financialStatus
          cancelledAt
          subtotal { amount }
          totalRefunded { amount }
        }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
`;

type Profile = { id: string; firstName: string | null; email: string | null; orders: OrderForPoints[] };

async function loadProfile(endpoints: Endpoints, session: { accessToken: string; origin: string }): Promise<Profile> {
  const orders: OrderForPoints[] = [];
  let after: string | null = null;
  let first: CustomerData["customer"] | null = null;
  // A handful of pages at most; stop at 1,000 orders to stay quick.
  for (let page = 0; page < 10; page++) {
    const data: CustomerData = await customerAccountQuery<CustomerData>(endpoints, session, CUSTOMER_QUERY, {
      after,
    });
    first ??= data.customer;
    for (const o of data.customer.orders.nodes) {
      orders.push({
        id: o.id,
        name: o.name,
        processedAt: o.processedAt,
        subtotalCents: toCents(o.subtotal?.amount),
        refundedCents: toCents(o.totalRefunded?.amount),
        financialStatus: o.financialStatus,
        cancelled: !!o.cancelledAt,
      });
    }
    const { hasNextPage, endCursor } = data.customer.orders.pageInfo;
    if (!hasNextPage || !endCursor) break;
    after = endCursor;
  }
  return {
    id: first!.id,
    firstName: first!.firstName,
    email: first!.emailAddress?.emailAddress ?? null,
    orders,
  };
}

function handleAccountError(res: Response, err: unknown, what: string) {
  if (err instanceof AccountConfigError || err instanceof ShopifyConfigError) {
    res.status(503).json({ error: err.message });
    return;
  }
  if (err instanceof LedgerConflictError) {
    res.status(409).json({ error: err.message });
    return;
  }
  logger.error({ err }, `Account request failed: ${what}`);
  res.status(502).json({ error: "We couldn't reach the store just now. Please try again in a moment." });
}

// ── Sign in / out ─────────────────────────────────────────────────────────────

router.get("/login", async (req: Request, res: Response) => {
  try {
    const config = requireAccountConfig();
    const endpoints = await getEndpoints(config.shopDomain);
    const state = randomToken();
    const nonce = randomToken();
    const verifier = randomToken(48);
    const login = { state, nonce, verifier, returnTo: safeReturnTo(req.query["returnTo"]) };
    setCookie(res, req, LOGIN_COOKIE, seal(login, config.sessionSecret), 600);
    res.redirect(
      302,
      authorizeUrl(endpoints, config, {
        redirectUri: `${siteOrigin(req)}/api/account/callback`,
        state,
        nonce,
        codeChallenge: pkceChallenge(verifier),
      }),
    );
  } catch (err) {
    logger.error({ err }, "Sign-in could not start");
    res.redirect(302, "/account?signin=failed");
  }
});

router.get("/callback", async (req: Request, res: Response) => {
  const config = getAccountConfig();
  const login = config
    ? unseal<{ state: string; nonce: string; verifier: string; returnTo: string }>(
        parseCookies(req.headers.cookie)[LOGIN_COOKIE],
        config.sessionSecret,
      )
    : null;
  if (config) setCookie(res, req, LOGIN_COOKIE, "", 0);
  const code = typeof req.query["code"] === "string" ? req.query["code"] : "";
  if (!config || !login || !code || req.query["state"] !== login.state) {
    logger.warn({ hasLogin: !!login, error: req.query["error"] }, "Sign-in callback rejected");
    res.redirect(302, "/account?signin=failed");
    return;
  }
  try {
    const endpoints = await getEndpoints(config.shopDomain);
    const tokens = await exchangeCode(endpoints, config, {
      code,
      redirectUri: `${siteOrigin(req)}/api/account/callback`,
      codeVerifier: login.verifier,
      origin: siteOrigin(req),
    });
    const nonce = idTokenNonce(tokens.idToken);
    if (nonce !== null && nonce !== login.nonce) throw new Error("Sign-in nonce did not match");
    saveSession(res, req, config, tokens);
    res.redirect(302, login.returnTo);
  } catch (err) {
    logger.error({ err }, "Sign-in could not finish");
    res.redirect(302, "/account?signin=failed");
  }
});

router.get("/logout", async (req: Request, res: Response) => {
  const config = getAccountConfig();
  const tokens = config ? readSession(req, config) : null;
  clearSession(res, req);
  let target: string | null = null;
  if (config && tokens) {
    try {
      target = logoutUrl(await getEndpoints(config.shopDomain), tokens.idToken, `${siteOrigin(req)}/account`);
    } catch (err) {
      logger.warn({ err }, "Couldn't reach Shopify to sign out there too");
    }
  }
  res.redirect(302, target ?? "/account");
});

// ── Points ────────────────────────────────────────────────────────────────────

router.get("/me", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "private, no-store");
  const config = getAccountConfig();
  if (!config) {
    res.json({ enabled: false, program: PROGRAM, customer: null });
    return;
  }
  try {
    const customer = await withCustomer(req, res, config, async (endpoints, session) => {
      const profile = await loadProfile(endpoints, session);
      const admin = getAdminConfig();
      let ledger = mergeOrders(emptyLedger(), profile.orders).ledger;
      if (admin) {
        const saved = await readLedger(admin, profile);
        const merged = mergeOrders(saved.ledger, profile.orders);
        ledger = merged.ledger;
        // Remember each order's points so they keep counting later. Best effort:
        // if it fails, the next visit tries again.
        if (merged.changed) {
          await writeLedger(admin, saved.customerId, ledger, saved.digest).catch((err) =>
            logger.warn({ err }, "Couldn't save order points yet"),
          );
        }
      }
      const { orders, ...points } = summarizePoints(ledger);
      return {
        firstName: profile.firstName,
        email: profile.email,
        points,
        orders: orders.slice(0, 50),
        rewards: ledger.rewards,
      };
    });
    res.json({ enabled: true, program: PROGRAM, customer });
  } catch (err) {
    handleAccountError(res, err, "load account");
  }
});

type VariantData = {
  node: {
    id: string;
    title: string;
    availableForSale: boolean;
    price: { amount: string };
    product: { title: string };
  } | null;
};

router.post("/rewards/redeem", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const config = requireAccountConfig();
    const admin = getAdminConfig();
    if (!admin) {
      res.status(503).json({ error: "Free items can't be claimed yet. Please try again later." });
      return;
    }
    const { variantId, cartId } = req.body ?? {};
    if (typeof variantId !== "string" || !variantId.startsWith("gid://shopify/ProductVariant/")) {
      res.status(400).json({ error: "Choose a design and size first" });
      return;
    }

    const outcome = await withCustomer(req, res, config, async (endpoints, session) => {
      const [profile, variantData] = await Promise.all([
        loadProfile(endpoints, session),
        shopifyStorefrontRequest<VariantData>(
          `query Variant($id: ID!) {
            node(id: $id) { ... on ProductVariant { id title availableForSale price { amount } product { title } } }
          }`,
          { id: variantId },
        ),
      ]);
      const variant = variantData.node;
      if (!variant?.id || !variant.availableForSale) return { status: 400, error: "That size is sold out" } as const;

      // Reserve the points first. The save fails if another claim got there first,
      // so the same points can never pay for two items.
      const saved = await readLedger(admin, profile);
      const { ledger } = mergeOrders(saved.ledger, profile.orders);
      const points = summarizePoints(ledger);
      if (points.available < REWARDS.freeItemPoints) {
        return {
          status: 400,
          error: `You need ${REWARDS.freeItemPoints} points for a free item. You have ${points.available}.`,
        } as const;
      }
      const reward: RewardEntry = {
        code: newRewardCode(),
        points: REWARDS.freeItemPoints,
        productTitle: variant.product.title,
        variantTitle: variant.title === "Default Title" ? null : variant.title,
        valueCents: toCents(variant.price.amount),
        createdAt: new Date().toISOString(),
      };
      const reserved = { ...ledger, spent: ledger.spent + REWARDS.freeItemPoints, rewards: [...ledger.rewards, reward] };
      await writeLedger(admin, saved.customerId, reserved, saved.digest);

      try {
        await createFreeItemCode(admin, {
          code: reward.code,
          variantId: variant.id,
          amountCents: reward.valueCents,
          title: `EP GEAR Rewards: free ${reward.productTitle} (${profile.email ?? profile.id})`,
        });
      } catch (err) {
        // Give the points back so a failed claim costs nothing.
        const again = await readLedger(admin, profile);
        await writeLedger(
          admin,
          again.customerId,
          {
            ...again.ledger,
            spent: Math.max(0, again.ledger.spent - REWARDS.freeItemPoints),
            rewards: again.ledger.rewards.filter((r) => r.code !== reward.code),
          },
          again.digest,
        ).catch((undoErr) => logger.error({ undoErr, code: reward.code }, "Couldn't return points after a failed claim"));
        throw err;
      }

      const cart = await addFreeItemToCart(typeof cartId === "string" ? cartId : null, variant.id, reward.code);
      return { status: 200, reward, cart } as const;
    });

    if (!outcome) {
      res.status(401).json({ error: "Please sign in again to claim your free item" });
      return;
    }
    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ reward: outcome.reward, cart: outcome.cart });
  } catch (err) {
    handleAccountError(res, err, "redeem reward");
  }
});

type CartResult = { cart: GqlCart | null; userErrors: { message: string }[] };

/** Puts the free item in the shopper's cart (or a new one) and applies its code next to any codes already there. */
async function addFreeItemToCart(cartId: string | null, variantId: string, code: string) {
  const lines = [{ merchandiseId: variantId, quantity: 1 }];
  let cart: GqlCart | null = null;
  if (cartId) {
    const added = await shopifyStorefrontRequest<{ cartLinesAdd: CartResult }>(
      `${CART_FRAGMENT}
      mutation Add($cartId: ID!, $lines: [CartLineInput!]!) {
        cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ...CartFields } userErrors { message } }
      }`,
      { cartId, lines },
    );
    cart = added.cartLinesAdd.userErrors.length ? null : added.cartLinesAdd.cart;
  }
  if (!cart) {
    const created = await shopifyStorefrontRequest<{ cartCreate: CartResult }>(
      `${CART_FRAGMENT}
      mutation Create($lines: [CartLineInput!]!, $codes: [String!]) {
        cartCreate(input: { lines: $lines, discountCodes: $codes }) { cart { ...CartFields } userErrors { message } }
      }`,
      { lines, codes: [code] },
    );
    if (!created.cartCreate.cart) throw new Error(created.cartCreate.userErrors.map((e) => e.message).join("; "));
    return mapCart(created.cartCreate.cart);
  }
  const codes = [...new Set([...cart.discountCodes.map((d) => d.code), code])];
  const updated = await shopifyStorefrontRequest<{ cartDiscountCodesUpdate: CartResult }>(
    `${CART_FRAGMENT}
    mutation Codes($cartId: ID!, $codes: [String!]) {
      cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $codes) { cart { ...CartFields } userErrors { message } }
    }`,
    { cartId: cart.id, codes },
  );
  return mapCart(updated.cartDiscountCodesUpdate.cart ?? cart);
}

export default router;
