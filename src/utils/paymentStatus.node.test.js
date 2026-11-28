import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createOrderPaymentSettlementUpdate } from "./paymentStatus.js";

const timestamp = "2026-11-27T15:00:00.000Z";
const fixedNow = () => new Date(timestamp);

 describe("cashier payment settlement", () => {
  test("settles legacy awaiting_payment orders as ready, not handed over", () => {
    const update = createOrderPaymentSettlementUpdate(
      { status: "awaiting_payment", payment_status: "unpaid", total_price: 12.5 },
      { method: "cash" },
      fixedNow,
    );
    assert.deepEqual(update, {
      payment_status: "paid",
      paid_at: timestamp,
      payment_method: "cash",
      cash_amount: 12.5,
      card_amount: 0,
      status: "ready",
      is_completed: false,
      completed_at: null,
    });
  });

  test("requires a payment selection at settlement time", () => {
    assert.throws(() => createOrderPaymentSettlementUpdate(
      { status: "ready", payment_status: "unpaid", total_price: 12.5 },
      null,
      fixedNow,
    ), /اختر طريقة الدفع/);
  });

  test("does not change the fulfillment state of an unpaid ready order when paid", () => {
    const update = createOrderPaymentSettlementUpdate(
      { status: "ready", payment_status: "unpaid", total_price: 12.5 },
      { method: "card" },
      fixedNow,
    );
    assert.equal(update.payment_status, "paid");
    assert.equal(update.payment_method, "card");
    assert.equal("status" in update, false);
    assert.equal("is_completed" in update, false);
  });

  test("keeps an already handed-over order served when collecting later payment", () => {
    const update = createOrderPaymentSettlementUpdate(
      { status: "served", is_completed: true, completed_at: "2026-11-27T14:00:00.000Z", payment_status: "unpaid", total_price: 12.5 },
      { method: "cash" },
      fixedNow,
    );
    assert.equal("status" in update, false);
    assert.equal(update.payment_status, "paid");
    assert.equal(update.payment_method, "cash");
  });

  test("allows Unspecified as a paid method without fabricating cash or card amounts", () => {
    const update = createOrderPaymentSettlementUpdate(
      { status: "served", payment_status: "unpaid", total_price: 12.5 },
      { method: "unspecified" },
      fixedNow,
    );
    assert.equal(update.payment_status, "paid");
    assert.equal(update.payment_method, null);
    assert.equal(update.cash_amount, 0);
    assert.equal(update.card_amount, 0);
    assert.equal("status" in update, false);
  });
});
