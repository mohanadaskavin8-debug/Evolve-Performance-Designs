/**
 * EP GEAR rewards: every $1 spent on gear earns 1 point, and 250 points buy
 * one free item. All the arithmetic lives here so it can be tested on its own.
 *
 * Points come from the customer's Shopify orders. Each order's points are also
 * saved on the customer's record in Shopify (JSON metafield `ep_rewards.ledger`,
 * see shopifyAdmin.ts) together with the points spent, so an order keeps
 * counting even after Shopify stops listing it (its order history can be
 * limited to recent months).
 */
import { randomInt } from "node:crypto";

export const REWARDS = {
  /** Points per whole dollar spent on products (after discounts, before shipping and tax). */
  pointsPerDollar: 1,
  /** Points one free item costs. */
  freeItemPoints: 250,
} as const;

/** The parts of a Shopify order that matter for points, in cents. */
export type OrderForPoints = {
  id: string;
  name: string;
  processedAt: string;
  /** Products after discounts, before shipping and tax. */
  subtotalCents: number;
  /** Everything refunded so far. */
  refundedCents: number;
  /** Shopify financial status, e.g. PAID, PARTIALLY_REFUNDED, PENDING. */
  financialStatus: string | null;
  cancelled: boolean;
};

export type OrderPoints = {
  id: string;
  name: string;
  processedAt: string;
  points: number;
  /** "earned" counts now; "pending" counts once payment goes through; "none" never will. */
  status: "earned" | "pending" | "none";
};

const PAID = new Set(["PAID", "PARTIALLY_REFUNDED"]);
const WAITING = new Set(["PENDING", "AUTHORIZED", "PARTIALLY_PAID"]);

/** Points for one order: whole dollars kept after refunds. Cancelled or fully refunded orders earn nothing. */
export function pointsForOrder(order: OrderForPoints): OrderPoints {
  const status = (order.financialStatus ?? "").toUpperCase();
  const keptCents = Math.max(0, order.subtotalCents - Math.max(0, order.refundedCents));
  const points = Math.floor(keptCents / 100) * REWARDS.pointsPerDollar;
  const base = { id: order.id, name: order.name, processedAt: order.processedAt };
  if (order.cancelled || points === 0) return { ...base, points: 0, status: "none" };
  if (PAID.has(status)) return { ...base, points, status: "earned" };
  if (WAITING.has(status)) return { ...base, points, status: "pending" };
  return { ...base, points: 0, status: "none" };
}

/** A free-item code the customer has already claimed. */
export type RewardEntry = {
  code: string;
  points: number;
  productTitle: string;
  variantTitle: string | null;
  valueCents: number;
  createdAt: string;
};

export type Ledger = {
  spent: number;
  rewards: RewardEntry[];
  /** Points per order as last seen, by order id. */
  orders: Record<string, OrderPoints>;
};

export const emptyLedger = (): Ledger => ({ spent: 0, rewards: [], orders: {} });

const STATUSES = new Set(["earned", "pending", "none"]);

/** Reads the stored ledger, tolerating a missing or damaged value. */
export function parseLedger(raw: string | null | undefined): Ledger {
  if (!raw) return emptyLedger();
  try {
    const value = JSON.parse(raw) as Partial<Ledger>;
    const spent = Number.isFinite(value.spent) && (value.spent as number) > 0 ? Math.floor(value.spent as number) : 0;
    const rewards = Array.isArray(value.rewards) ? value.rewards.filter((r) => r && typeof r.code === "string") : [];
    const orders: Record<string, OrderPoints> = {};
    if (value.orders && typeof value.orders === "object") {
      for (const [id, o] of Object.entries(value.orders)) {
        if (o && Number.isFinite(o.points) && STATUSES.has(o.status)) orders[id] = { ...o, id };
      }
    }
    return { spent, rewards, orders };
  } catch {
    return emptyLedger();
  }
}

/**
 * Adds the orders Shopify lists now to the saved ones (newest facts win;
 * orders Shopify no longer lists keep their saved points). `changed` says
 * whether the ledger needs saving.
 */
export function mergeOrders(ledger: Ledger, fresh: OrderForPoints[]): { ledger: Ledger; changed: boolean } {
  const orders = { ...ledger.orders };
  let changed = false;
  for (const order of fresh) {
    const next = pointsForOrder(order);
    const before = orders[order.id];
    if (!before || before.points !== next.points || before.status !== next.status || before.name !== next.name) {
      orders[order.id] = next;
      changed = true;
    }
  }
  return { ledger: { ...ledger, orders }, changed };
}

export type PointsSummary = {
  earned: number;
  pending: number;
  spent: number;
  available: number;
  freeItemPoints: number;
  /** Points still needed for the next free item (0 when one can be claimed now). */
  toNextReward: number;
  orders: OrderPoints[];
};

/** Points totals from a ledger whose orders are up to date (see mergeOrders). */
export function summarizePoints(ledger: Ledger): PointsSummary {
  const perOrder = Object.values(ledger.orders).sort((a, b) => b.processedAt.localeCompare(a.processedAt));
  const earned = perOrder.filter((o) => o.status === "earned").reduce((sum, o) => sum + o.points, 0);
  const pending = perOrder.filter((o) => o.status === "pending").reduce((sum, o) => sum + o.points, 0);
  // Refunds after a reward was claimed can push spent above earned; never show a negative balance.
  const available = Math.max(0, earned - ledger.spent);
  return {
    earned,
    pending,
    spent: ledger.spent,
    available,
    freeItemPoints: REWARDS.freeItemPoints,
    toNextReward: Math.max(0, REWARDS.freeItemPoints - available),
    orders: perOrder,
  };
}

/** Converts Shopify's decimal amount ("24.99") to integer cents. */
export function toCents(amount: string | number | null | undefined): number {
  const n = typeof amount === "number" ? amount : Number.parseFloat(amount ?? "");
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

// No 0/O or 1/I/L, so codes are easy to read out.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A one-time free-item code like EPFREE-7KQ2-M9XD. */
export function newRewardCode(): string {
  const pick = (n: number) => Array.from({ length: n }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return `EPFREE-${pick(4)}-${pick(4)}`;
}
