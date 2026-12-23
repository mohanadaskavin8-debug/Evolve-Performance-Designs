import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCookies, pkceChallenge, seal, serializeCookie, unseal } from "./session";

test("sealed values round-trip and can't be read or altered without the secret", () => {
  const sealed = seal({ at: "token", exp: 123 }, "secret-one");
  assert.deepEqual(unseal(sealed, "secret-one"), { at: "token", exp: 123 });
  assert.equal(unseal(sealed, "secret-two"), null);
  const flipped = sealed.slice(0, -2) + (sealed.endsWith("A") ? "BB" : "AA");
  assert.equal(unseal(flipped, "secret-one"), null);
  assert.equal(unseal(undefined, "secret-one"), null);
  assert.ok(!sealed.includes("token"));
});

test("cookies parse and serialize safely", () => {
  assert.deepEqual(parseCookies("a=1; b=hello%20there; c"), { a: "1", b: "hello there" });
  const set = serializeCookie("ep_session", "x y", { maxAge: 60, secure: true });
  assert.equal(set, "ep_session=x%20y; Path=/; Max-Age=60; HttpOnly; SameSite=Lax; Secure");
});

test("PKCE challenge matches the RFC 7636 example", () => {
  assert.equal(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
});
