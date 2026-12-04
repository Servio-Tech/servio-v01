import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  clearCustomerPaymentAttempt,
  clearCustomerPaymentDraft,
  isActiveCustomerPaymentDraft,
  matchesCustomerPaymentItems,
  readCustomerPaymentDraft,
  saveCustomerPaymentDraft,
} from "./customerPaymentDraft.js";

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

const items = [{ id: "item-1", cartItemId: "line-1", quantity: 2, price: 12, selected_addons: [] }];

describe("customer payment draft recovery", () => {
  test("persists cart and notes while omitting customer contact details", () => {
    const storage = createMemoryStorage();
    const draft = { status: "initiated", items, notes: "بدون ثلج", orderId: "order-1", paymentSessionId: "session-1" };

    assert.equal(saveCustomerPaymentDraft("Cafe-A", draft, { storage, now: 1000 }), true);
    const restored = readCustomerPaymentDraft("cafe-a", { storage, now: 1001 });

    assert.deepEqual(restored, { ...draft, version: 1, updatedAt: 1000 });
    assert.equal("customerEmail" in restored, false);
    assert.equal("customerName" in restored, false);
  });

  test("keeps an unresolved payment active regardless of age", () => {
    const storage = createMemoryStorage();
    saveCustomerPaymentDraft("cafe-a", { status: "uncertain", items, orderId: "order-1" }, { storage, now: 1 });

    const restored = readCustomerPaymentDraft("cafe-a", { storage, now: 30 * 24 * 60 * 60 * 1000 });
    assert.equal(restored?.status, "uncertain");
    assert.equal(isActiveCustomerPaymentDraft(restored), true);
  });

  test("expires confirmed failure drafts after 24 hours", () => {
    const storage = createMemoryStorage();
    saveCustomerPaymentDraft("cafe-a", { status: "failed", items }, { storage, now: 1000 });

    const restored = readCustomerPaymentDraft("cafe-a", { storage, now: 1000 + 24 * 60 * 60 * 1000 + 1 });
    assert.equal(restored, null);
  });

  test("does not clear a different order draft", () => {
    const storage = createMemoryStorage();
    saveCustomerPaymentDraft("cafe-a", { status: "failed", items, orderId: "order-2" }, { storage, now: 1000 });

    assert.equal(clearCustomerPaymentDraft("cafe-a", "order-1", { storage, now: 1000 }), false);
    assert.equal(readCustomerPaymentDraft("cafe-a", { storage, now: 1000 })?.orderId, "order-2");
    assert.equal(clearCustomerPaymentDraft("cafe-a", "order-2", { storage, now: 1000 }), true);
    assert.equal(readCustomerPaymentDraft("cafe-a", { storage, now: 1000 }), null);
  });

  test("does not clear a newer unresolved attempt without an order id", () => {
    const storage = createMemoryStorage();
    const newerAttempt = { status: "uncertain", requestId: "new-request", items, notes: "keep me" };
    saveCustomerPaymentDraft("cafe-a", newerAttempt, { storage, now: 1000 });

    assert.equal(clearCustomerPaymentDraft("cafe-a", "old-order", { storage, now: 1000 }), false);
    assert.equal(readCustomerPaymentDraft("cafe-a", { storage, now: 1000 })?.requestId, "new-request");
    assert.equal(clearCustomerPaymentDraft("cafe-a", undefined, { storage, now: 1000, expectedRequestId: "old-request" }), false);
    assert.equal(readCustomerPaymentDraft("cafe-a", { storage, now: 1000 })?.notes, "keep me");
  });

  test("clears only the payment-attempt key that matches the expected request id", () => {
    const storage = createMemoryStorage();
    storage.setItem("servio.paymentAttempt.cafe-a", JSON.stringify({ requestId: "new-request" }));

    assert.equal(clearCustomerPaymentAttempt("cafe-a", "old-request", { storage }), false);
    assert.equal(JSON.parse(storage.getItem("servio.paymentAttempt.cafe-a")).requestId, "new-request");
    assert.equal(clearCustomerPaymentAttempt("cafe-a", "new-request", { storage }), true);
    assert.equal(storage.getItem("servio.paymentAttempt.cafe-a"), null);
  });

  test("requires the restored cart to exactly match the saved order snapshot", () => {
    assert.equal(matchesCustomerPaymentItems(items, items), true);
    assert.equal(matchesCustomerPaymentItems([], items), false);
    assert.equal(matchesCustomerPaymentItems([{ ...items[0], quantity: 1 }], items), false);
  });
});
