import test from "node:test";
import assert from "node:assert/strict";
import { createMenuImageCache } from "./menuImageCache.js";

test("batches image lookups, deduplicates concurrent/completed loads including no-image results", async () => {
  const calls = [];
  const cache = createMenuImageCache(async (ids) => { calls.push(ids); return ids.filter((id) => id !== "empty").map((id) => ({ id, image: `${id}.webp` })); });
  const first = cache.load("a");
  assert.equal(cache.load("a"), first);
  const result = await Promise.all([first, cache.load("b"), cache.load("empty")]);
  assert.equal(calls.length, 1);
  assert.equal(result[2].image, null);
  assert.equal((await cache.load("a")).image, "a.webp");
  assert.equal((await cache.load("empty")).error, false);
  assert.equal(calls.length, 1);
  cache.dispose();
});

test("bounded concurrency and separate scope caches", async () => {
  let running = 0, peak = 0;
  const cache = createMenuImageCache(async (ids) => { peak = Math.max(peak, ++running); await new Promise((r) => setTimeout(r, 10)); running--; return ids.map((id) => ({ id, image: "one.webp" })); }, () => {}, { batchSize: 2, concurrency: 2 });
  await Promise.all(Array.from({ length: 11 }, (_, id) => cache.load(id + 1)));
  assert.equal(peak, 2);
  const otherBranch = createMenuImageCache(async (ids) => ids.map((id) => ({ id, image: "two.webp" })));
  assert.equal(otherBranch.peek(1), undefined);
  assert.equal((await otherBranch.load(1)).image, "two.webp");
  cache.dispose(); otherBranch.dispose();
});

test("an in-flight old image cannot replace a newly saved image", async () => {
  let finish;
  const updates = [];
  const cache = createMenuImageCache(() => new Promise((r) => { finish = r; }), (rows) => updates.push(...rows));
  const read = cache.load("a");
  await new Promise((r) => setTimeout(r, 25));
  cache.prime("a", "new.webp");
  finish([{ id: "a", image: "old.webp" }]);
  await read;
  assert.equal(cache.peek("a").image, "new.webp");
  assert.equal(updates.length, 0);
  cache.dispose();
});

test("failed requests are bounded and become retryable", async () => {
  let calls = 0;
  const cache = createMenuImageCache(async () => { calls++; throw new Error("offline"); }, () => {}, { retryAfter: 5 });
  assert.equal((await cache.load("a")).error, true);
  await cache.load("a");
  assert.equal(calls, 1);
  await new Promise((r) => setTimeout(r, 10));
  await cache.load("a");
  assert.equal(calls, 2);
  cache.dispose();
});
