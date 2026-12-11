import test from "node:test";
import assert from "node:assert/strict";
import { requestAIWaiter } from "./aiWaiterClient.js";

const items = [{ id: "a", name: "لاتيه بارد", description: "قهوة باردة", price: 20, available: true }, { id: "b", name: "غير متاح", price: 1, available: false }];
const input = { slug: "restaurant", branchSlug: "main", items, categories: [], messages: [{ id: "welcome", role: "assistant", content: "هلا" }, { role: "user", content: "مشروب بارد" }] };

test("client sends scope and bounded conversation only, accepts available IDs and ignores model checkout", async () => {
  let body;
  const result = await requestAIWaiter({ ...input, fetchImpl: async (_, options) => {
    body = JSON.parse(options.body);
    return new Response(JSON.stringify({ reply: "جرب هذا", item_ids: ["a", "a", "b", "other"], checkout: true, mode: "ai" }), { headers: { "content-type": "application/json" } });
  } });
  assert.deepEqual(body, { slug: "restaurant", branch_slug: "main", language: "ar", messages: [{ role: "user", content: "مشروب بارد" }] });
  assert.deepEqual(result.item_ids, ["a"]);
  assert.equal(result.checkout, false);
  assert.equal(result.mode, "ai");
});

test("SPA fallback HTML cannot be treated as AI JSON", async () => {
  const result = await requestAIWaiter({ ...input, fetchImpl: async () => new Response("<html></html>", { headers: { "content-type": "text/html" } }) });
  assert.equal(result.mode, "fallback");
  assert.deepEqual(result.item_ids, ["a"]);
});

test("timeout returns real-menu fallback", async () => {
  const result = await requestAIWaiter({ ...input, timeoutMs: 5, fetchImpl: async (_, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("timeout", "AbortError")))) });
  assert.equal(result.mode, "fallback");
  assert.deepEqual(result.item_ids, ["a"]);
});

test("navigation cancellation does not emit fallback into a different conversation", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(requestAIWaiter({ ...input, signal: controller.signal }), { name: "AbortError" });
});

test("rate-limit/server failures preserve local-menu suggestions", async () => {
  const result = await requestAIWaiter({ ...input, fetchImpl: async () => new Response("limit", { status: 429 }) });
  assert.equal(result.mode, "fallback");
});
