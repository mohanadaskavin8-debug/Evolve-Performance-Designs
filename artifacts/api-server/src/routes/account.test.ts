import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createServer, type Server } from "node:http";
import express from "express";
import accountRouter, { safeReturnTo } from "./account";
import { resetEndpointCache } from "../lib/customerAccount";
import { resetAdminTokenCache } from "../lib/shopifyAdmin";
import { seal } from "../lib/session";

const SHOP = "test-shop.myshopify.com";
const SECRET = "test-session-secret-123456";

process.env.SHOPIFY_STORE_DOMAIN = SHOP;
process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "storefront-token";
process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID = "client-123";
process.env.SESSION_SECRET = SECRET;
process.env.SHOPIFY_ADMIN_ACCESS_TOKEN = "admin-token";
process.env.PUBLIC_SITE_URL = "https://epgear.test";

// ── A pretend Shopify ─────────────────────────────────────────────────────────

type Call = { url: string; init: RequestInit; body: any };
let calls: Call[] = [];
let ledgerValue: string | null = null;
let ledgerDigest = "digest-0";
let orders: any[] = [];
let failDiscount = false;
let staleOnce = false;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

const cartWith = (codes: string[]) => ({
  id: "gid://shopify/Cart/abc?key=k",
  checkoutUrl: "https://shop/checkout",
  totalQuantity: 1,
  cost: { subtotalAmount: { amount: "0.0" } },
  discountCodes: codes.map((code) => ({ code, applicable: true })),
  lines: {
    nodes: [
      {
        id: "line-1",
        quantity: 1,
        cost: { totalAmount: { amount: "0.0" }, subtotalAmount: { amount: "29.99" } },
        merchandise: {
          id: "gid://shopify/ProductVariant/7",
          title: "Medium",
          price: { amount: "29.99" },
          image: { url: "https://cdn/x.jpg" },
          product: { title: "Silent Volt", handle: "silent-volt", featuredImage: null },
        },
      },
    ],
  },
});

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith("http://127.0.0.1")) return realFetch(input, init);
  const raw = typeof init.body === "string" ? init.body : "";
  let body: any = raw;
  try {
    body = JSON.parse(raw);
  } catch {
    body = Object.fromEntries(new URLSearchParams(raw));
  }
  calls.push({ url, init, body });

  if (url.endsWith("/.well-known/openid-configuration")) {
    return json({
      authorization_endpoint: "https://shopify.com/authentication/1/oauth/authorize",
      token_endpoint: "https://shopify.com/authentication/1/oauth/token",
      end_session_endpoint: "https://shopify.com/authentication/1/logout",
    });
  }
  if (url.endsWith("/.well-known/customer-account-api")) {
    return json({ graphql_api: "https://shopify.com/1/account/customer/api/2026-04/graphql" });
  }
  if (url.endsWith("/oauth/token")) {
    return json({ access_token: "fresh-access", refresh_token: "fresh-refresh", expires_in: 3600, id_token: "a.b.c" });
  }
  if (url.includes("/account/customer/api/")) {
    return json({
      data: {
        customer: {
          id: "gid://shopify/Customer/42",
          firstName: "Mo",
          emailAddress: { emailAddress: "mo@example.com" },
          orders: { nodes: orders, pageInfo: { hasNextPage: false, endCursor: null } },
        },
      },
    });
  }
  if (url.includes("/admin/api/")) {
    const q: string = body.query;
    if (q.includes("query Ledger")) {
      const found = {
        id: "gid://shopify/Customer/42",
        metafield: ledgerValue ? { value: ledgerValue, compareDigest: ledgerDigest } : null,
      };
      return json({ data: { byId: found, byEmail: found } });
    }
    if (q.includes("metafieldsSet")) {
      const mf = body.variables.metafields[0];
      const expected = ledgerValue ? ledgerDigest : null;
      if (staleOnce || mf.compareDigest !== expected) {
        staleOnce = false;
        return json({ data: { metafieldsSet: { userErrors: [{ message: "stale", code: "STALE_OBJECT" }] } } });
      }
      ledgerValue = mf.value;
      ledgerDigest = `digest-${Math.random()}`;
      return json({ data: { metafieldsSet: { metafields: [{ id: "m" }], userErrors: [] } } });
    }
    if (q.includes("discountCodeBasicCreate")) {
      if (failDiscount) return json({ data: { discountCodeBasicCreate: { codeDiscountNode: null, userErrors: [{ message: "nope" }] } } });
      return json({ data: { discountCodeBasicCreate: { codeDiscountNode: { id: "d" }, userErrors: [] } } });
    }
  }
  if (url.includes("/api/2026-04/graphql.json")) {
    const q: string = body.query;
    if (q.includes("query Variant")) {
      return json({
        data: {
          node: {
            id: "gid://shopify/ProductVariant/7",
            title: "Medium",
            availableForSale: true,
            price: { amount: "29.99" },
            product: { title: "Silent Volt" },
          },
        },
      });
    }
    if (q.includes("cartCreate")) return json({ data: { cartCreate: { cart: cartWith(body.variables.codes), userErrors: [] } } });
    if (q.includes("cartLinesAdd")) return json({ data: { cartLinesAdd: { cart: cartWith(["OLD"]), userErrors: [] } } });
    if (q.includes("cartDiscountCodesUpdate")) {
      return json({ data: { cartDiscountCodesUpdate: { cart: cartWith(body.variables.codes), userErrors: [] } } });
    }
  }
  throw new Error(`unexpected fetch ${url}`);
}) as typeof fetch;

// ── App under test ────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());
app.use("/api/account", accountRouter);
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/account`;
after(() => server.close());

const signedIn = () =>
  `ep_session=${seal({ accessToken: "acc", refreshToken: "ref", expiresAt: Date.now() + 3_600_000 }, SECRET)}`;

const paid = (id: string, subtotal: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `#${id}`,
  processedAt: "2026-12-01T00:00:00Z",
  financialStatus: "PAID",
  cancelledAt: null,
  subtotal: { amount: subtotal },
  totalRefunded: { amount: "0.0" },
  ...extra,
});

beforeEach(() => {
  calls = [];
  ledgerValue = null;
  ledgerDigest = "digest-0";
  orders = [paid("1001", "200.00"), paid("1002", "75.50")];
  failDiscount = false;
  staleOnce = false;
  resetEndpointCache();
  resetAdminTokenCache();
});

const redeem = (cookie: string, body: object) =>
  realFetch(`${base}/rewards/redeem`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });

// ── Tests ─────────────────────────────────────────────────────────────────────

test("returnTo only allows this site's own pages", () => {
  assert.equal(safeReturnTo("/cart"), "/cart");
  assert.equal(safeReturnTo("//evil.com"), "/account");
  assert.equal(safeReturnTo("https://evil.com"), "/account");
  assert.equal(safeReturnTo("/\\evil.com"), "/account");
  assert.equal(safeReturnTo("/api/account/logout"), "/account");
});

test("login sends the shopper to Shopify with PKCE and remembers where to come back", async () => {
  const resp = await realFetch(`${base}/login?returnTo=/cart`, { redirect: "manual" });
  assert.equal(resp.status, 302);
  const to = new URL(resp.headers.get("location")!);
  assert.equal(to.origin + to.pathname, "https://shopify.com/authentication/1/oauth/authorize");
  assert.equal(to.searchParams.get("client_id"), "client-123");
  assert.equal(to.searchParams.get("redirect_uri"), "https://epgear.test/api/account/callback");
  assert.equal(to.searchParams.get("code_challenge_method"), "S256");
  assert.match(resp.headers.get("set-cookie") ?? "", /ep_login=.+HttpOnly; SameSite=Lax; Secure/);
});

test("callback with a wrong state is refused", async () => {
  const start = await realFetch(`${base}/login`, { redirect: "manual" });
  const cookie = (start.headers.get("set-cookie") ?? "").split(";")[0]!;
  const resp = await realFetch(`${base}/callback?code=c&state=wrong`, { redirect: "manual", headers: { cookie } });
  assert.equal(resp.headers.get("location"), "/account?signin=failed");
});

test("callback swaps the code for tokens and signs the shopper in", async () => {
  const start = await realFetch(`${base}/login?returnTo=/cart`, { redirect: "manual" });
  const cookie = (start.headers.get("set-cookie") ?? "").split(";")[0]!;
  const state = new URL(start.headers.get("location")!).searchParams.get("state");
  const resp = await realFetch(`${base}/callback?code=the-code&state=${state}`, { redirect: "manual", headers: { cookie } });
  assert.equal(resp.headers.get("location"), "/cart");
  assert.match(resp.headers.get("set-cookie") ?? "", /ep_session=[^;]{20,}/);
  const tokenCall = calls.find((c) => c.url.endsWith("/oauth/token"))!;
  assert.equal(tokenCall.body.grant_type, "authorization_code");
  assert.equal(tokenCall.body.code, "the-code");
  assert.ok(tokenCall.body.code_verifier);
  const headers = tokenCall.init.headers as Record<string, string>;
  assert.equal(headers.Authorization, undefined);
  assert.equal(headers.Origin, "https://epgear.test");
});

test("a confidential client signs token calls with its secret instead of PKCE", async () => {
  process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET = "client-secret";
  try {
    const start = await realFetch(`${base}/login`, { redirect: "manual" });
    assert.equal(new URL(start.headers.get("location")!).searchParams.get("code_challenge"), null);
    const cookie = (start.headers.get("set-cookie") ?? "").split(";")[0]!;
    const state = new URL(start.headers.get("location")!).searchParams.get("state");
    await realFetch(`${base}/callback?code=c&state=${state}`, { redirect: "manual", headers: { cookie } });
    const tokenCall = calls.find((c) => c.url.endsWith("/oauth/token"))!;
    assert.equal(tokenCall.body.code_verifier, undefined);
    assert.equal(
      (tokenCall.init.headers as Record<string, string>).Authorization,
      `Basic ${Buffer.from("client-123:client-secret").toString("base64")}`,
    );
  } finally {
    delete process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET;
  }
});

test("me: signed out shows the program only, without calling Shopify", async () => {
  const data: any = await (await realFetch(`${base}/me`)).json();
  assert.deepEqual(data, { enabled: true, program: { pointsPerDollar: 1, freeItemPoints: 250 }, customer: null });
  assert.equal(calls.length, 0);
});

test("me: signed in shows points from orders minus points spent", async () => {
  ledgerValue = JSON.stringify({ spent: 0, rewards: [] });
  const data: any = await (await realFetch(`${base}/me`, { headers: { cookie: signedIn() } })).json();
  assert.equal(data.customer.firstName, "Mo");
  assert.equal(data.customer.points.earned, 275);
  assert.equal(data.customer.points.available, 275);
  assert.equal(data.customer.orders.length, 2);
  const gql = calls.find((c) => c.url.includes("/account/customer/api/"))!;
  assert.equal((gql.init.headers as Record<string, string>).Authorization, "acc");
  assert.equal((gql.init.headers as Record<string, string>).Origin, "https://epgear.test");
  // Each order's points are saved so they keep counting later.
  assert.deepEqual(Object.keys(JSON.parse(ledgerValue!).orders).sort(), ["1001", "1002"]);

  // Later Shopify stops listing the older order: its points still count.
  orders = [paid("1002", "75.50")];
  const later: any = await (await realFetch(`${base}/me`, { headers: { cookie: signedIn() } })).json();
  assert.equal(later.customer.points.earned, 275);
});

test("redeem: spends 250 points, creates a one-time code and puts the item in the cart", async () => {
  const resp = await redeem(signedIn(), { variantId: "gid://shopify/ProductVariant/7", cartId: "gid://shopify/Cart/abc?key=k" });
  assert.equal(resp.status, 200);
  const data: any = await resp.json();
  assert.match(data.reward.code, /^EPFREE-/);
  assert.equal(data.reward.valueCents, 2999);
  assert.deepEqual(JSON.parse(ledgerValue!).spent, 250);
  assert.deepEqual(data.cart.discountCodes.map((d: any) => d.code), ["OLD", data.reward.code]);
  const discount = calls.find((c) => c.body?.query?.includes("discountCodeBasicCreate"))!.body.variables.discount;
  assert.equal(discount.usageLimit, 1);
  assert.equal(discount.customerGets.value.discountAmount.amount, "29.99");
  assert.deepEqual(discount.customerGets.items.products.productVariantsToAdd, ["gid://shopify/ProductVariant/7"]);

  // The same points can't be spent twice.
  const second = await redeem(signedIn(), { variantId: "gid://shopify/ProductVariant/7" });
  assert.equal(second.status, 400);
  assert.match(((await second.json()) as any).error, /You have 25/);
});

test("redeem: not enough points, signed out, and a claim racing another", async () => {
  orders = [paid("1001", "120.00")];
  assert.equal((await redeem(signedIn(), { variantId: "gid://shopify/ProductVariant/7" })).status, 400);
  assert.equal((await redeem("", { variantId: "gid://shopify/ProductVariant/7" })).status, 401);
  orders = [paid("1001", "300.00")];
  staleOnce = true;
  assert.equal((await redeem(signedIn(), { variantId: "gid://shopify/ProductVariant/7" })).status, 409);
  assert.equal(ledgerValue, null);
});

test("redeem: if the code can't be made, the points are given back", async () => {
  failDiscount = true;
  const resp = await redeem(signedIn(), { variantId: "gid://shopify/ProductVariant/7" });
  assert.equal(resp.status, 502);
  const ledger = JSON.parse(ledgerValue!);
  assert.deepEqual([ledger.spent, ledger.rewards], [0, []]);
});

test("expired access token is refreshed and saved", async () => {
  const cookie = `ep_session=${seal({ accessToken: "old", refreshToken: "ref", expiresAt: Date.now() - 1000 }, SECRET)}`;
  const resp = await realFetch(`${base}/me`, { headers: { cookie } });
  assert.equal(((await resp.json()) as any).customer.firstName, "Mo");
  assert.equal(calls.find((c) => c.url.endsWith("/oauth/token"))!.body.grant_type, "refresh_token");
  assert.match(resp.headers.get("set-cookie") ?? "", /ep_session=/);
});
