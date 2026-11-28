import test from "node:test";
import assert from "node:assert/strict";
import {
  filterCashierOrders,
  getActiveCashierOrders,
  getCashierOrderStatusCounts,
  getFulfillmentStatus,
  matchesCashierOrderAge,
  sortCashierOrdersByPriority,
} from "./orderFilterLogic.js";
import { createOrderPaymentSettlementUpdate } from "../../../utils/paymentStatus.js";

const makeOrder = (id, status, paymentStatus = "unpaid", createdAt = "2026-01-01T10:00:00Z", isCompleted = false) => ({
  id,
  status,
  payment_status: paymentStatus,
  is_completed: isCompleted,
  created_at: createdAt,
  items: [{ name: "قهوة", quantity: 1, price: 10 }],
});

const orders = [
  makeOrder("new", "pending"),
  makeOrder("prep", "preparing"),
  makeOrder("ready-paid", "ready", "paid"),
  makeOrder("awaiting", "awaiting_payment"),
  makeOrder("ready-unpaid", "ready"),
  makeOrder("served-unpaid", "served", "unpaid", "2026-01-01T09:00:00Z", true),
  makeOrder("served-paid", "served", "paid", "2026-01-01T09:00:00Z", true),
  makeOrder("cancelled", "cancelled"),
  makeOrder("completed-pending", "pending", "unpaid", "2026-01-01T08:00:00Z", true),
  { ...makeOrder("bad-items", "pending"), items: [] },
];

test("shows active fulfillment work and handed-over unpaid orders in one cashier queue", () => {
  assert.deepEqual(filterCashierOrders(orders, "all", "all").map(({ id }) => id), [
    "new", "prep", "ready-paid", "awaiting", "ready-unpaid", "served-unpaid",
  ]);
  assert.deepEqual(filterCashierOrders(orders, "pending").map(({ id }) => id), ["new"]);
  assert.deepEqual(filterCashierOrders(orders, "preparing").map(({ id }) => id), ["prep"]);
  assert.deepEqual(filterCashierOrders(orders, "ready").map(({ id }) => id), ["ready-paid", "awaiting", "ready-unpaid"]);
  assert.deepEqual(filterCashierOrders(orders, "payment_due").map(({ id }) => id), [
    "new", "prep", "awaiting", "ready-unpaid", "served-unpaid",
  ]);
  assert.equal(getFulfillmentStatus(orders.find(({ id }) => id === "awaiting")), "ready");
});

test("age thresholds compare elapsed minutes and update correctly as time advances", () => {
  const now = Date.parse("2026-01-01T10:10:00Z");
  const fresh = makeOrder("fresh", "pending", "unpaid", "2026-01-01T10:08:30Z");
  const threeMinutes = makeOrder("three", "pending", "unpaid", "2026-01-01T10:07:00Z");
  const tenMinutes = makeOrder("ten", "pending", "unpaid", "2026-01-01T10:00:00Z");

  assert.equal(matchesCashierOrderAge(fresh, "3", now), false);
  assert.equal(matchesCashierOrderAge(threeMinutes, "3", now), true);
  assert.equal(matchesCashierOrderAge(tenMinutes, "10", now), true);
  assert.deepEqual(filterCashierOrders([fresh, threeMinutes, tenMinutes], "all", "5", now).map(({ id }) => id), ["ten"]);
  assert.deepEqual(filterCashierOrders([fresh], "all", "all", now).map(({ id }) => id), ["fresh"]);
});

test("status counts include active statuses and all payment-due orders", () => {
  assert.deepEqual(getCashierOrderStatusCounts(orders), {
    all: 6,
    pending: 1,
    preparing: 1,
    ready: 3,
    payment_due: 5,
  });
});

test("paying a legacy awaiting-payment order makes it ready but never marks it handed over", () => {
  const order = { ...makeOrder("settled", "awaiting_payment"), total_price: 12.5 };
  const settlement = createOrderPaymentSettlementUpdate(order, { method: "cash" });
  const settledOrder = { ...order, ...settlement };

  assert.equal(settledOrder.status, "ready");
  assert.equal(settledOrder.payment_status, "paid");
  assert.equal(settledOrder.is_completed, false);
  assert.equal(settledOrder.completed_at, null);
  assert.deepEqual(getActiveCashierOrders([settledOrder]).map(({ id }) => id), ["settled"]);
});

test("collecting payment for an already handed-over order closes the due queue without changing fulfillment", () => {
  const order = { ...makeOrder("settled", "served", "unpaid", undefined, true), total_price: 12.5 };
  const settledOrder = { ...order, ...createOrderPaymentSettlementUpdate(order, { method: "unspecified" }) };

  assert.equal(settledOrder.status, "served");
  assert.equal(settledOrder.is_completed, true);
  assert.equal(settledOrder.payment_status, "paid");
  assert.equal(settledOrder.payment_method, null);
  assert.deepEqual(getActiveCashierOrders([settledOrder]), []);
});

test("sorts by workflow urgency and then oldest order without mutating the queue", () => {
  const queue = [
    makeOrder("ready-paid", "ready", "paid", "2026-01-01T09:00:00Z"),
    makeOrder("newer-pending", "pending", "unpaid", "2026-01-01T10:05:00Z"),
    makeOrder("older-pending", "pending", "unpaid", "2026-01-01T10:00:00Z"),
    makeOrder("preparing", "preparing"),
    makeOrder("served-unpaid", "served", "unpaid", "2026-01-01T08:00:00Z", true),
    makeOrder("ready-unpaid", "ready"),
  ];

  assert.deepEqual(sortCashierOrdersByPriority(queue).map(({ id }) => id), [
    "older-pending", "newer-pending", "preparing", "served-unpaid", "ready-unpaid", "ready-paid",
  ]);
  assert.equal(queue[0].id, "ready-paid");
});
