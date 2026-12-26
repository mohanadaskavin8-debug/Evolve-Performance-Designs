/**
 * Shopify Admin API, used only by the rewards program to (1) remember how
 * many points each customer has spent and (2) create one-time free-item codes.
 *
 * Configuration (Vercel environment variables), either:
 *
 *   SHOPIFY_ADMIN_CLIENT_ID + SHOPIFY_ADMIN_CLIENT_SECRET
 *       the app's Client ID and Secret from Shopify's Dev Dashboard; the
 *       server swaps them for a 24-hour access token by itself (Shopify's
 *       "client credentials grant"), or
 *   SHOPIFY_ADMIN_ACCESS_TOKEN
 *       a permanent "shpat_..." token from an older custom app.
 *
 * The app needs the read_customers, write_customers and write_discounts
 * scopes, plus Shopify's "protected customer data" access (name and email).
 */
import { normalizeShopDomain } from "./shopifyStorefrontClient";
import { parseLedger, type Ledger } from "./rewards";

export const ADMIN_API_VERSION = "2026-10";
const FETCH_TIMEOUT_MS = 10_000;

export const LEDGER_NAMESPACE = "ep_rewards";
export const LEDGER_KEY = "ledger";

export type AdminConfig =
  | { shopDomain: string; kind: "token"; accessToken: string }
  | { shopDomain: string; kind: "client"; clientId: string; clientSecret: string };

export function getAdminConfig(): AdminConfig | null {
  const shopDomain = normalizeShopDomain(process.env.SHOPIFY_STORE_DOMAIN ?? "");
  if (!shopDomain) return null;
  const accessToken = (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN ?? "").trim();
  if (accessToken) return { shopDomain, kind: "token", accessToken };
  const clientId = (process.env.SHOPIFY_ADMIN_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.SHOPIFY_ADMIN_CLIENT_SECRET ?? "").trim();
  if (clientId && clientSecret) return { shopDomain, kind: "client", clientId, clientSecret };
  return null;
}

let tokenCache: { key: string; token: string; expiresAt: number } | null = null;

/** Only for tests. */
export function resetAdminTokenCache() {
  tokenCache = null;
}

async function adminToken(config: AdminConfig): Promise<string> {
  if (config.kind === "token") return config.accessToken;
  const key = `${config.shopDomain}:${config.clientId}`;
  if (tokenCache && tokenCache.key === key && tokenCache.expiresAt - 60_000 > Date.now()) return tokenCache.token;
  const resp = await fetch(`https://${config.shopDomain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }).toString(),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const json = (await resp.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!resp.ok || !json.access_token) {
    throw new Error(`Shopify Admin sign-in failed (${resp.status}${json.error ? `: ${json.error}` : ""})`);
  }
  tokenCache = { key, token: json.access_token, expiresAt: Date.now() + (Number(json.expires_in) || 3600) * 1000 };
  return json.access_token;
}

type GqlError = { message?: string };

export async function adminRequest<T>(
  config: AdminConfig,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const resp = await fetch(`https://${config.shopDomain}/admin/api/${ADMIN_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Shopify-Access-Token": await adminToken(config),
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (resp.status === 401 || resp.status === 403) {
    if (config.kind === "client") resetAdminTokenCache();
    throw new Error(`Shopify Admin API refused the request (${resp.status}); check the app's access and scopes.`);
  }
  const json = (await resp.json().catch(() => ({}))) as { data?: T; errors?: GqlError[] };
  if (!resp.ok || json.errors?.length) {
    throw new Error(`Shopify Admin API error (${resp.status}): ${JSON.stringify(json.errors ?? json)}`);
  }
  return json.data as T;
}

type LedgerField = { id: string; metafield: { value: string; compareDigest: string } | null } | null;

const LEDGER_FIELDS = `id metafield(namespace: "${LEDGER_NAMESPACE}", key: "${LEDGER_KEY}") { value compareDigest }`;

/**
 * The customer's saved points and claimed codes, plus a fingerprint to detect
 * changes made at the same time. Looks the customer up by the id from sign-in,
 * falling back to their email address.
 */
export async function readLedger(
  config: AdminConfig,
  customer: { id: string; email: string | null },
): Promise<{ customerId: string; ledger: Ledger; digest: string | null }> {
  const data = await adminRequest<{ byId: LedgerField; byEmail?: LedgerField }>(
    config,
    customer.email
      ? `query Ledger($id: ID!, $email: String!) {
          byId: customer(id: $id) { ${LEDGER_FIELDS} }
          byEmail: customerByIdentifier(identifier: { emailAddress: $email }) { ${LEDGER_FIELDS} }
        }`
      : `query Ledger($id: ID!) { byId: customer(id: $id) { ${LEDGER_FIELDS} } }`,
    customer.email ? { id: customer.id, email: customer.email } : { id: customer.id },
  );
  const found = data.byId ?? data.byEmail ?? null;
  if (!found) throw new Error("Customer not found in Shopify");
  const field = found.metafield;
  return { customerId: found.id, ledger: parseLedger(field?.value), digest: field?.compareDigest ?? null };
}

export class LedgerConflictError extends Error {
  constructor() {
    super("Your points changed while we were saving. Please try again.");
    this.name = "LedgerConflictError";
  }
}

type UserError = { field?: string[] | null; message: string; code?: string | null };

/**
 * Saves the ledger only if nobody changed it since it was read (`digest`;
 * null = it must not exist yet). Two claims at the same moment can't both win.
 */
export async function writeLedger(
  config: AdminConfig,
  customerId: string,
  ledger: Ledger,
  digest: string | null,
): Promise<void> {
  const data = await adminRequest<{ metafieldsSet: { userErrors: UserError[] } }>(
    config,
    `mutation SaveLedger($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) { metafields { id } userErrors { field message code } }
    }`,
    {
      metafields: [
        {
          ownerId: customerId,
          namespace: LEDGER_NAMESPACE,
          key: LEDGER_KEY,
          type: "json",
          value: JSON.stringify(ledger),
          compareDigest: digest,
        },
      ],
    },
  );
  const errors = data.metafieldsSet.userErrors;
  const isConflict = (e: UserError) =>
    /STALE|DIGEST/i.test(e.code ?? "") ||
    (e.field ?? []).some((f) => /compareDigest/i.test(f)) ||
    /stale|digest|changed since/i.test(e.message);
  if (errors.some(isConflict)) {
    throw new LedgerConflictError();
  }
  if (errors.length) throw new Error(`Couldn't save points: ${errors.map((e) => e.message).join("; ")}`);
}

/** A one-time code worth exactly one of this item (fixed amount off that variant, once). */
export async function createFreeItemCode(
  config: AdminConfig,
  opts: { code: string; variantId: string; amountCents: number; title: string },
): Promise<void> {
  const data = await adminRequest<{
    discountCodeBasicCreate: { codeDiscountNode: { id: string } | null; userErrors: UserError[] };
  }>(
    config,
    `mutation FreeItem($discount: DiscountCodeBasicInput!) {
      discountCodeBasicCreate(basicCodeDiscount: $discount) {
        codeDiscountNode { id }
        userErrors { field message code }
      }
    }`,
    {
      discount: {
        title: opts.title,
        code: opts.code,
        startsAt: new Date().toISOString(),
        usageLimit: 1,
        appliesOncePerCustomer: true,
        context: { all: "ALL" },
        customerGets: {
          value: { discountAmount: { amount: (opts.amountCents / 100).toFixed(2), appliesOnEachItem: false } },
          items: { products: { productVariantsToAdd: [opts.variantId] } },
        },
        // Combines with order discounts so a store-wide sale (an automatic
        // "Amount off order" discount) still applies to the rest of the cart:
        // the free item comes off first, then the sale's percentage.
        combinesWith: { orderDiscounts: true, productDiscounts: false, shippingDiscounts: true },
      },
    },
  );
  const { codeDiscountNode, userErrors } = data.discountCodeBasicCreate;
  if (userErrors.length || !codeDiscountNode) {
    throw new Error(`Couldn't create the free-item code: ${userErrors.map((e) => e.message).join("; ")}`);
  }
}
