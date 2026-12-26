import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_SALE, saleFromProbeCart, type ProbeCart } from "./sale";

const cart = (over: Partial<ProbeCart> & { line?: ProbeCart["lines"]["nodes"][number]["discountAllocations"] }): ProbeCart => ({
  discountAllocations: over.discountAllocations ?? [],
  lines: { nodes: [{ discountAllocations: over.line ?? [] }] },
});

const automatic = (percentage: number | null, title = "Debut Drop") => ({
  __typename: "CartAutomaticDiscountAllocation",
  title,
  discountApplication: { value: percentage == null ? {} : { percentage } },
});

test("no discounts means no sale", () => {
  assert.deepEqual(saleFromProbeCart(cart({})), NO_SALE);
  assert.deepEqual(saleFromProbeCart(null), NO_SALE);
});

test("an automatic percentage off the whole order is a sale", () => {
  assert.deepEqual(saleFromProbeCart(cart({ discountAllocations: [automatic(20)] })), {
    active: true,
    percentOff: 20,
    title: "Debut Drop",
  });
});

test("an automatic percentage off products (on the line) is a sale", () => {
  assert.equal(saleFromProbeCart(cart({ line: [automatic(15, "Spring")] })).percentOff, 15);
});

test("fixed amounts and discount codes are not a store-wide sale", () => {
  assert.deepEqual(saleFromProbeCart(cart({ discountAllocations: [automatic(null)] })), NO_SALE);
  assert.deepEqual(
    saleFromProbeCart(
      cart({ line: [{ __typename: "CartCodeDiscountAllocation", discountApplication: { value: { percentage: 20 } } }] }),
    ),
    NO_SALE,
  );
});

test("the biggest automatic percentage wins", () => {
  const sale = saleFromProbeCart(cart({ discountAllocations: [automatic(10, "Small")], line: [automatic(20, "Big")] }));
  assert.deepEqual(sale, { active: true, percentOff: 20, title: "Big" });
});
