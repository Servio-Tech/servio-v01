import test from "node:test";
import assert from "node:assert/strict";
import { getFallbackWaiterResponse } from "./aiWaiterCore.js";

const menu = [{ id: "burger", name: "برجر", description: "لحم وجبن", ingredient_names: ["لحم", "جبن"], available: true, price: 25 }];
test("exact welcome quick question provides current-menu cards during AI outage", () => {
  const response = getFallbackWaiterResponse("وش ترشّح لي؟", menu);
  assert.deepEqual(response.item_ids, ["burger"]);
});
test("Saudi ingredient question returns only declared components with staff disclaimer", () => {
  const response = getFallbackWaiterResponse("وش مكونات البرجر؟", menu);
  assert.deepEqual(response.item_ids, ["burger"]);
  assert.match(response.reply, /لحم/);
  assert.match(response.reply, /جبن/);
  assert.match(response.reply, /ليست وصفة كاملة/);
  assert.match(response.reply, /طاقم المطعم/);
});
