/**
 * Shopify Customer Account API: lets shoppers sign in with the store's own
 * customer accounts (email code, no password) and reads their orders.
 *
 * Configuration (Vercel environment variables):
 *
 *   SHOPIFY_STORE_DOMAIN                    already used for products, e.g. "ep-23446707.myshopify.com"
 *   SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID      from Shopify Admin → Sales channels → Headless →
 *                                           the storefront → Customer Account API → Client ID
 *   SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET  leave unset for a "Public" client (recommended, the
 *                                           same set-up as Shopify's own Hydrogen); set it only
 *                                           when the client type is "Confidential"
 *   SESSION_SECRET                          any long random text; encrypts the sign-in cookie
 *
 * Shopify's sign-in addresses are looked up from the store's own
 * /.well-known/ files, so nothing else has to be typed in. Shopify checks
 * that every call carries the site's address (Origin), which must be listed
 * under "JavaScript origins" in the Customer Account API settings.
 */
import { normalizeShopDomain } from "./shopifyStorefrontClient";

export const CUSTOMER_ACCOUNT_API_VERSION = "2026-04";
const FETCH_TIMEOUT_MS = 10_000;
export const SCOPES = "openid email customer-account-api:full";

export class AccountConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountConfigError";
  }
}

/** Shopify refused our tokens (expired or revoked): the shopper has to sign in again. */
export class SignedOutError extends Error {
  constructor(message = "Please sign in again") {
    super(message);
    this.name = "SignedOutError";
  }
}

export type AccountConfig = {
  shopDomain: string;
  clientId: string;
  clientSecret: string | null;
  sessionSecret: string;
};

/** Null when accounts aren't set up yet; the site then hides account features. */
export function getAccountConfig(): AccountConfig | null {
  const shopDomain = normalizeShopDomain(process.env.SHOPIFY_STORE_DOMAIN ?? "");
  const clientId = (process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET ?? "").trim() || null;
  const sessionSecret = (process.env.SESSION_SECRET ?? "").trim();
  if (!shopDomain || !clientId || sessionSecret.length < 16) return null;
  return { shopDomain, clientId, clientSecret, sessionSecret };
}

export function requireAccountConfig(): AccountConfig {
  const config = getAccountConfig();
  if (!config) {
    throw new AccountConfigError(
      "Customer accounts aren't set up yet — SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID and SESSION_SECRET (16+ characters) are needed.",
    );
  }
  return config;
}

export type Endpoints = {
  authorize: string;
  token: string;
  logout: string;
  graphql: string;
};

let endpointCache: { shop: string; at: number; value: Endpoints } | null = null;

/** Sign-in and API addresses from the store's discovery files (cached for an hour). */
export async function getEndpoints(shopDomain: string): Promise<Endpoints> {
  if (endpointCache && endpointCache.shop === shopDomain && Date.now() - endpointCache.at < 3_600_000) {
    return endpointCache.value;
  }
  const [openid, api] = await Promise.all([
    fetchJson(`https://${shopDomain}/.well-known/openid-configuration`),
    fetchJson(`https://${shopDomain}/.well-known/customer-account-api`),
  ]);
  const value: Endpoints = {
    authorize: String(openid.authorization_endpoint ?? ""),
    token: String(openid.token_endpoint ?? ""),
    logout: String(openid.end_session_endpoint ?? ""),
    graphql: String(api.graphql_api ?? ""),
  };
  if (!value.authorize || !value.token || !value.graphql) {
    throw new AccountConfigError(
      "This store's customer accounts aren't switched on — turn on new customer accounts in Shopify Admin → Settings → Customer accounts.",
    );
  }
  endpointCache = { shop: shopDomain, at: Date.now(), value };
  return value;
}

/** Only for tests. */
export function resetEndpointCache() {
  endpointCache = null;
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const resp = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { Accept: "application/json" } });
  if (!resp.ok) throw new Error(`${new URL(url).pathname} answered ${resp.status}`);
  return (await resp.json()) as Record<string, unknown>;
}

export function authorizeUrl(
  endpoints: Endpoints,
  config: AccountConfig,
  opts: { redirectUri: string; state: string; nonce: string; codeChallenge: string },
): string {
  const url = new URL(endpoints.authorize);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", opts.redirectUri);
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("state", opts.state);
  url.searchParams.set("nonce", opts.nonce);
  // Public clients prove themselves with PKCE; confidential ones with their secret.
  if (!config.clientSecret) {
    url.searchParams.set("code_challenge", opts.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.toString();
}

/** What we keep in the encrypted session cookie. */
export type Tokens = {
  accessToken: string;
  refreshToken: string | null;
  /** Milliseconds since 1970 when the access token stops working. */
  expiresAt: number;
  idToken: string | null;
};

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
};

async function tokenRequest(
  endpoints: Endpoints,
  config: AccountConfig,
  params: Record<string, string>,
  origin: string,
): Promise<Tokens> {
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
    "User-Agent": "EP GEAR storefront",
    Origin: origin,
  };
  if (config.clientSecret) {
    headers.Authorization = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`;
  }
  const resp = await fetch(endpoints.token, {
    method: "POST",
    headers,
    body: new URLSearchParams({ client_id: config.clientId, ...params }).toString(),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const json = (await resp.json().catch(() => ({}))) as TokenResponse;
  if (!resp.ok || !json.access_token) {
    const reason = json.error_description || json.error || `status ${resp.status}`;
    if (resp.status === 400 || resp.status === 401) throw new SignedOutError(`Shopify sign-in failed: ${reason}`);
    throw new Error(`Shopify sign-in failed: ${reason}`);
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? params.refresh_token ?? null,
    expiresAt: Date.now() + Math.max(60, Number(json.expires_in) || 3600) * 1000,
    idToken: json.id_token ?? null,
  };
}

export function exchangeCode(
  endpoints: Endpoints,
  config: AccountConfig,
  opts: { code: string; redirectUri: string; codeVerifier: string; origin: string },
): Promise<Tokens> {
  return tokenRequest(
    endpoints,
    config,
    {
      grant_type: "authorization_code",
      code: opts.code,
      redirect_uri: opts.redirectUri,
      ...(config.clientSecret ? {} : { code_verifier: opts.codeVerifier }),
    },
    opts.origin,
  );
}

export async function refreshTokens(
  endpoints: Endpoints,
  config: AccountConfig,
  tokens: Tokens,
  origin: string,
): Promise<Tokens> {
  if (!tokens.refreshToken) throw new SignedOutError();
  const next = await tokenRequest(
    endpoints,
    config,
    { grant_type: "refresh_token", refresh_token: tokens.refreshToken },
    origin,
  );
  return { ...next, idToken: next.idToken ?? tokens.idToken };
}

/** Reads the `nonce` claim from an ID token (no signature check needed: it came straight from Shopify over HTTPS). */
export function idTokenNonce(idToken: string | null): string | null {
  if (!idToken) return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8"));
    return typeof payload.nonce === "string" ? payload.nonce : null;
  } catch {
    return null;
  }
}

export function logoutUrl(endpoints: Endpoints, idToken: string | null, returnTo: string): string | null {
  if (!endpoints.logout || !idToken) return null;
  const url = new URL(endpoints.logout);
  url.searchParams.set("id_token_hint", idToken);
  url.searchParams.set("post_logout_redirect_uri", returnTo);
  return url.toString();
}

export async function customerAccountQuery<T>(
  endpoints: Endpoints,
  session: { accessToken: string; origin: string },
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const resp = await fetch(endpoints.graphql, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      // The bare token, without "Bearer".
      Authorization: session.accessToken,
      Origin: session.origin,
      "User-Agent": "EP GEAR storefront",
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (resp.status === 401 || resp.status === 403) throw new SignedOutError();
  const json = (await resp.json().catch(() => ({}))) as { data?: T; errors?: { message?: string }[] };
  if (!resp.ok || json.errors?.length) {
    throw new Error(`Shopify customer account error (${resp.status}): ${JSON.stringify(json.errors ?? json)}`);
  }
  return json.data as T;
}
