import { test } from "node:test";
import assert from "node:assert/strict";
import { mapCart, type GqlCart } from "./shop";

const money = (amount: string) => ({ amount });

function cart(over: Partial<GqlCart> = {}): GqlCart {
  return {
    id: "gid://shopify/Cart/1?key=a",
    checkoutUrl: "https://example.com/checkout",
    totalQuantity: 2,
    cost: { subtotalAmount: money("80.00") },
    discountCodes: [],
    discountAllocations: [],
    lines: {
      nodes: [
        {
          id: "line-1",
          quantity: 2,
          cost: { totalAmount: money("80.00"), subtotalAmount: money("80.00") },
          discountAllocations: [],
          merchandise: {
            id: "variant-1",
            title: "Default Title",
            price: money("40.00"),
            image: null,
            product: { title: "Red Oni", handle: "limitless-energy", featuredImage: null },
          },
        },
      ],
    },
    ...over,
  };
}

test("a cart with no discounts totals its subtotal", () => {
  const mapped = mapCart(cart());
  assert.equal(mapped.totalInCents, 8000);
  assert.deepEqual(mapped.automaticDiscounts, []);
  assert.equal(mapped.codeDiscountInCents, 0);
});

test("a whole-order sale comes off the total and is named", () => {
  const mapped = mapCart(
    cart({
      discountAllocations: [
        { __typename: "CartAutomaticDiscountAllocation", title: "Debut Drop", discountedAmount: money("16.00") },
      ],
    }),
  );
  assert.equal(mapped.subtotalInCents, 8000);
  assert.equal(mapped.totalInCents, 6400);
  assert.deepEqual(mapped.automaticDiscounts, [{ title: "Debut Drop", amountInCents: 1600 }]);
});

test("line discounts are split into sale and rewards, and already in the subtotal", () => {
  const base = cart();
  const line = base.lines.nodes[0]!;
  const mapped = mapCart({
    ...base,
    cost: { subtotalAmount: money("24.00") },
    lines: {
      nodes: [
        {
          ...line,
          cost: { totalAmount: money("24.00"), subtotalAmount: money("80.00") },
          discountAllocations: [
            { __typename: "CartAutomaticDiscountAllocation", title: "Debut Drop", discountedAmount: money("16.00") },
            { __typename: "CartCodeDiscountAllocation", discountedAmount: money("40.00") },
          ],
        },
      ],
    },
  });
  assert.equal(mapped.totalInCents, 2400);
  assert.equal(mapped.lines[0]!.automaticDiscountInCents, 1600);
  assert.deepEqual(mapped.automaticDiscounts, [{ title: "Debut Drop", amountInCents: 1600 }]);
  assert.equal(mapped.codeDiscountInCents, 4000);
});

test("a missing cart is the empty shape", () => {
  const mapped = mapCart(null);
  assert.equal(mapped.id, null);
  assert.equal(mapped.totalInCents, 0);
});
