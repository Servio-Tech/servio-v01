import test from "node:test";
import assert from "node:assert/strict";
import { buildTapCustomer } from "./tapCustomer.js";

test("Tap receives required placeholder identity fields when customer inputs are blank", () => {
  assert.deepEqual(buildTapCustomer({ name: "", email: "", orderId: "a2b3c4" }), {
    first_name: "Guest",
    email: "guest+a2b3c4@servio.invalid",
  });
});

test("provided customer fields are preserved while only blank fields are filled", () => {
  assert.deepEqual(buildTapCustomer({ name: "  Sara  ", email: "  Sara@example.com  ", orderId: "order-1" }), {
    first_name: "Sara",
    email: "sara@example.com",
  });
  assert.deepEqual(buildTapCustomer({ name: "Sara", email: "", orderId: "order-2" }), {
    first_name: "Sara",
    email: "guest+order-2@servio.invalid",
  });
  assert.deepEqual(buildTapCustomer({ name: "", email: "SARA@example.com", orderId: "order-3" }), {
    first_name: "Guest",
    email: "sara@example.com",
  });
});
