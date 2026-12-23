import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REWARDS,
  emptyLedger,
  mergeOrders,
  newRewardCode,
  parseLedger,
  pointsForOrder,
  summarizePoints,
  toCents,
  type OrderForPoints,
} from "./rewards";

const order = (over: Partial<OrderForPoints>): OrderForPoints => ({
  id: "gid://shopify/Order/1",
  name: "#1001",
  processedAt: "2026-12-01T10:00:00Z",
  subtotalCents: 0,
  refundedCents: 0,
  financialStatus: "PAID",
  cancelled: false,
  ...over,
});

test("one point per whole dollar of products", () => {
  assert.equal(pointsForOrder(order({ subtotalCents: 5498 })).points, 54);
  assert.equal(pointsForOrder(order({ subtotalCents: 99 })).points, 0);
});

test("refunds take points away; cancelled and fully refunded orders earn nothing", () => {
  assert.equal(pointsForOrder(order({ subtotalCents: 5498, refundedCents: 2499, financialStatus: "PARTIALLY_REFUNDED" })).points, 29);
  assert.equal(pointsForOrder(order({ subtotalCents: 5498, refundedCents: 5498, financialStatus: "REFUNDED" })).status, "none");
  assert.equal(pointsForOrder(order({ subtotalCents: 5498, cancelled: true })).points, 0);
  assert.equal(pointsForOrder(order({ subtotalCents: 5498, financialStatus: "VOIDED" })).points, 0);
});

test("unpaid orders show as pending, not earned", () => {
  const p = pointsForOrder(order({ subtotalCents: 2999, financialStatus: "PENDING" }));
  assert.deepEqual([p.points, p.status], [29, "pending"]);
});

test("summary: available = earned - spent, never negative", () => {
  const orders = [
    order({ id: "a", subtotalCents: 20000 }),
    order({ id: "b", subtotalCents: 7500 }),
    order({ id: "c", subtotalCents: 3000, financialStatus: "PENDING" }),
  ];
  const { ledger } = mergeOrders(emptyLedger(), orders);
  const s = summarizePoints(ledger);
  assert.deepEqual([s.earned, s.pending, s.available, s.toNextReward], [275, 30, 275, 0]);
  const after = summarizePoints({ ...ledger, spent: REWARDS.freeItemPoints });
  assert.deepEqual([after.available, after.toNextReward], [25, 225]);
  assert.equal(summarizePoints({ ...emptyLedger(), spent: 250 }).available, 0);
});

test("saved orders keep counting after Shopify stops listing them; updates win", () => {
  const first = mergeOrders(emptyLedger(), [
    order({ id: "old", subtotalCents: 20000 }),
    order({ id: "new", subtotalCents: 5000, financialStatus: "PENDING" }),
  ]);
  assert.equal(first.changed, true);
  // Later Shopify only lists the newer order, which has now been paid.
  const later = mergeOrders(parseLedger(JSON.stringify(first.ledger)), [order({ id: "new", subtotalCents: 5000 })]);
  assert.equal(later.changed, true);
  const s = summarizePoints(later.ledger);
  assert.deepEqual([s.earned, s.pending], [250, 0]);
  assert.equal(mergeOrders(later.ledger, [order({ id: "new", subtotalCents: 5000 })]).changed, false);
});

test("ledger parsing tolerates missing or damaged values", () => {
  assert.deepEqual(parseLedger(null), emptyLedger());
  assert.deepEqual(parseLedger("not json"), emptyLedger());
  assert.equal(parseLedger('{"spent":250,"rewards":[{"code":"EPFREE-AAAA-BBBB"}]}').rewards.length, 1);
  assert.equal(parseLedger('{"spent":-5}').spent, 0);
});

test("money and codes", () => {
  assert.equal(toCents("24.99"), 2499);
  assert.equal(toCents(null), 0);
  assert.match(newRewardCode(), /^EPFREE-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
});
