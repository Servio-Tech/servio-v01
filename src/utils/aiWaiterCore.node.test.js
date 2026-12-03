import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { getCustomerItem, getFallbackWaiterResponse, isCheckoutIntent } from "./aiWaiterCore.js";

const categories = [
  { id: "food", name: "برجر" },
  { id: "cold", name: "مشروبات باردة" },
  { id: "hot", name: "مشروبات ساخنة" },
];
const items = [
  { id: "regular", name: "برجر عادي", description: "برجر غير حار", price: 20, available: true, category_id: "food" },
  { id: "spicy", name: "برجر حار", description: "صلصة شطة", price: 30, available: true, category_id: "food", promotionName: "عرض اليوم", promotionPrice: 18 },
  { id: "juice", name: "عصير برتقال", description: "", price: 12, available: true, category_id: "cold" },
  { id: "latte", name: "لاتيه", description: "قهوة", price: 18, available: true, category_id: "hot" },
  { id: "icecream", name: "آيس كريم مثلج", price: 10, available: true, category_id: "dessert" },
  { id: "gone", name: "برجر حار", price: 5, available: false, category_id: "food" },
];

function ids(text, menu = items, cats = categories) { return getFallbackWaiterResponse(text, menu, cats).item_ids; }

describe("checkout intent is deterministic and never an action", () => {
  for (const text of ["جهز لي", "جهّز لي برجر", "اطلب لي", "خلاص اعتمد الطلب", "اعتمد طلبي", "أكد الطلب", "place my order", "checkout", "I'm ready to order"]) {
    test(`detects ${text}`, () => assert.equal(isCheckoutIntent(text), true));
  }
  for (const text of ["وش تقترح؟", "لا تطلب لي", "مو أبي أطلب لي", "لا تجهز لي", "كيف اطلب؟", "how do I order", "do not place my order", "not ready to order", "order history"]) {
    test(`does not checkout for ${text}`, () => assert.equal(isCheckoutIntent(text), false));
  }
  test("checkout fallback sends no item IDs or side effects", () => {
    const response = getFallbackWaiterResponse("خلاص اعتمد الطلب", items, categories);
    assert.equal(response.checkout, true);
    assert.equal(response.mode, "fallback");
    assert.deepEqual(response.item_ids, []);
    assert.match(response.reply, /ما تم إرسال/);
  });
});

describe("customer item pricing matches MenuItemCard", () => {
  test("applies a finite lower named promotion without mutation", () => {
    const item = { id: 2, name: "Tea", price: "20", promotionName: "Deal", promotionPrice: "15" };
    const customer = getCustomerItem(item);
    assert.equal(customer.price, 15);
    assert.equal(item.price, "20");
    assert.notEqual(customer, item);
    assert.equal(customer.promotionName, "Deal");
  });
  for (const variation of [
    { promotionName: "", promotionPrice: 10 },
    { promotionName: "Deal", promotionPrice: 20 },
    { promotionName: "Deal", promotionPrice: 25 },
    { promotionName: "Deal", promotionPrice: "invalid" },
    { promotionName: "Deal", promotionPrice: Infinity },
  ]) {
    test(`ignores invalid/non-reducing promotion ${JSON.stringify(variation)}`, () => {
      const item = { price: 20, ...variation };
      assert.equal(getCustomerItem(item), item);
    });
  }
  test("supports a zero-price promotion and null input", () => {
    assert.equal(getCustomerItem({ price: 20, promotionName: "Free", promotionPrice: 0 }).price, 0);
    assert.equal(getCustomerItem(null), null);
  });
});

describe("current-menu fallback constraints", () => {
  for (const text of ["برجر تحت ٢٠", "برجر أقل من ۲۰", "برجر اقل من 20", "برجر under 20", "برجر below 20", "برجر less than 20", "برجر <20"]) {
    test(`strict budget excludes the exact boundary: ${text}`, () => assert.deepEqual(ids(text), ["spicy"]));
  }
  for (const text of ["برجر حتى ٢٠", "برجر ميزانيتي ۲۰", "برجر لا يتجاوز 20", "برجر ما يزيد عن 20", "برجر up to 20", "برجر at most 20", "برجر <=20", "برجر 20 ريال أو أقل", "برجر أقل من أو يساوي ٢٠", "برجر ٢٠ ريال"]) {
    test(`inclusive budget includes the exact boundary: ${text}`, () => assert.deepEqual(ids(text), ["spicy", "regular"]));
  }
  test("decimal Arabic/Persian budgets use the promotion customer price", () => {
    assert.deepEqual(ids("برجر تحت ١٨٫٥٠"), ["spicy"]);
    assert.deepEqual(ids("برجر تحت ۱۸"), []);
    assert.deepEqual(ids("برجر حتى ۱۸"), ["spicy"]);
  });
  test("generic budget requests build a complementary basket within the total", () => {
    const response = getFallbackWaiterResponse("ميزانيتي ٣٠ ريال", items, categories);
    assert.equal(response.item_ids.length, 2);
    const total = response.item_ids.reduce((sum, id) => sum + Number(items.find((item) => item.id === id)?.promotionPrice || items.find((item) => item.id === id)?.price), 0);
    assert.equal(total, 30);
    assert.doesNotMatch(response.reply, /كومبو|يرفع قيمة طلبك|زيادة المبيعات|خطة بيع/);
    assert.match(response.reply, /الإجمالي/);
  });
  test("budget replies sound like varied waiter recommendations", () => {
    const replies = ["ميزانيتي ٣٠", "عندي ٣٠ ريال", "ميزانيتي ثلاثين"]
      .map((text) => getFallbackWaiterResponse(text, items, categories).reply);
    assert.equal(new Set(replies).size, replies.length);
    for (const reply of replies) assert.doesNotMatch(reply, /كومبو|يرفع قيمة|زيادة المبيعات|خطة بيع|حسب الخوارزمية/);
  });
  test("mixed salty, sweet and juice requests use menu categories", () => {
    const menu = [
      { id: "savory", name: "طبق اليوم", price: 25, category_id: "savory" },
      { id: "sweet", name: "صحن خاص", price: 12, category_id: "sweet" },
      { id: "juice", name: "الشراب المتاح", price: 8, category_id: "juice" },
    ];
    const cats = [
      { id: "savory", name: "أطباق مالحة" },
      { id: "sweet", name: "حلويات" },
      { id: "juice", name: "عصائر" },
    ];
    const response = getFallbackWaiterResponse("شي مالح وحلو وعصير", menu, cats);
    assert.deepEqual(response.item_ids, ["savory", "sweet", "juice"]);
    assert.doesNotMatch(response.reply, /ما لقيت|عذرا|اعتذر/);
  });
  test("strict generic budgets never include a bundle at the exact boundary", () => {
    const response = getFallbackWaiterResponse("ميزانيتي أقل من ٣٠ ريال", items, categories);
    const total = response.item_ids.reduce((sum, id) => sum + Number(items.find((item) => item.id === id)?.promotionPrice || items.find((item) => item.id === id)?.price), 0);
    assert.ok(total < 30);
    assert.ok(response.item_ids.length >= 2);
  });
  test("spicy evidence comes only from names, descriptions, or category names", () => {
    assert.deepEqual(ids("أبغى شيء حار تحت ٢٠"), ["spicy"]);
    const menu = [{ id: "a", name: "طبق", description: "", price: 10, tags: ["spicy"] }];
    assert.deepEqual(ids("حار", menu, []), []);
    assert.deepEqual(ids("حار", [{ ...menu[0], category_id: "sp" }], [{ id: "sp", name: "أطباق حارة" }]), ["a"]);
    assert.deepEqual(ids("حار", [{ ...menu[0], description: "غير حار" }], []), []);
  });
  test("non-spicy requires explicit evidence instead of a missing spicy label", () => {
    for (const text of ["برجر غير حار", "برجر مو سبايسي", "برجر بدون شطة", "برجر not spicy", "برجر no spice"]) {
      assert.deepEqual(ids(text), ["regular"]);
    }
  });
  test("cold beverages can be established by categories, not guessed from juice alone", () => {
    assert.deepEqual(ids("أبغى مشروب بارد"), ["juice"]);
    assert.deepEqual(ids("مشروب بارد", [{ id: "a", name: "عصير برتقال", price: 10 }], []), []);
    assert.deepEqual(ids("cold drink", [{ id: "a", name: "Iced coffee", price: 10 }], []), ["a"]);
    assert.ok(!ids("شي بارد").includes("icecream"));
    assert.ok(!ids("مشروب بارد").includes("latte"));
  });
  for (const text of ["بيتزا", "برجر تحت ١", "أبغى مشروب بارد تحت ٥", "شي حار تحت ١٠"]) {
    test(`never replaces unmatched constraints with unrelated suggestions: ${text}`, () => assert.deepEqual(ids(text), []));
  }
  test("allergy requests cannot produce allergy-safe recommendations", () => {
    for (const text of ["عندي حساسية مكسرات", "nut allergy", "gluten-free", "بدون حليب", "خالي من الجلوتين", "بدون سمسم", "without sesame"]) {
      const response = getFallbackWaiterResponse(text, items, categories);
      assert.deepEqual(response.item_ids, []);
      assert.match(response.reply, /طاقم المطعم/);
      assert.match(response.reply, /التلوث المتبادل/);
    }
  });
  test("does not invent ingredients and unknown ingredient constraints give no IDs", () => {
    assert.deepEqual(ids("فيه فول سوداني؟"), []);
    const response = getFallbackWaiterResponse("وش تقترح", [{ id: "plain", name: "طبق اليوم", price: 20 }]);
    assert.doesNotMatch(response.reply, /دجاج|لحم|جبن/);
    assert.match(response.reply, /غير مذكورة/);
  });
  test("ingredient questions quote declared components, not an inferred complete recipe", () => {
    const menu = [{ id: "declared", name: "برجر", price: 20, ingredient_names: ["لحم", "خبز"] }];
    const response = getFallbackWaiterResponse("وش مكونات البرجر؟", menu);
    assert.deepEqual(response.item_ids, ["declared"]);
    assert.match(response.reply, /لحم، خبز/);
    assert.match(response.reply, /ليست وصفة كاملة/);
    assert.match(response.reply, /التلوث المتبادل/);
    assert.doesNotMatch(response.reply, /جبن|دجاج/);
    assert.deepEqual(getFallbackWaiterResponse("عندي حساسية، وش مكونات البرجر؟", menu).item_ids, []);
  });
  test("description-only and missing ingredient data never become an ingredient list", () => {
    const response = getFallbackWaiterResponse("مكونات برجر", [{ id: "plain", name: "برجر", price: 20, description: "طبق شهي" }]);
    assert.deepEqual(response.item_ids, []);
    assert.match(response.reply, /الوصف المكتوب/);
    assert.match(response.reply, /ما عندي قائمة مكونات معلنة/);
    assert.doesNotMatch(response.reply, /دجاج|جبن|لحم/);
  });
  test("large ingredient lists keep their safety qualification before truncation", () => {
    const menu = Array.from({ length: 3 }, (_, index) => ({ id: String(index), name: `برجر ${index}`, price: 20, ingredient_names: Array.from({ length: 20 }, () => "x".repeat(100)) }));
    const response = getFallbackWaiterResponse("مكونات برجر", menu);
    assert.ok(response.reply.length <= 1200);
    assert.match(response.reply, /ليست وصفة كاملة/);
    assert.match(response.reply, /التلوث المتبادل/);
  });
  test("never leaks another caller's menu and ignores unavailable or invalid-priced items", () => {
    assert.deepEqual(ids("وش تقترح", [{ id: "tenant-a", name: "طبق", price: 5 }], []), ["tenant-a"]);
    assert.deepEqual(ids("وش تقترح", [], []), []);
    assert.deepEqual(ids("وش تقترح", [{ id: "tenant-b", name: "طبق", price: 7 }], []), ["tenant-b"]);
    assert.deepEqual(ids("وش تقترح", [{ id: "gone", name: "طبق", price: 5, available: false }, { id: "nan", name: "طبق", price: "bad" }], []), []);
  });
  test("stable response has at most three string IDs and 1200 reply characters", () => {
    const response = getFallbackWaiterResponse("وش تقترح", items, categories);
    assert.deepEqual(Object.keys(response), ["reply", "item_ids", "checkout", "mode"]);
    assert.ok(response.item_ids.length <= 3);
    assert.ok(response.item_ids.every((id) => typeof id === "string"));
    assert.ok(response.reply.length <= 1200);
    assert.equal(response.checkout, false);
    assert.equal(response.mode, "fallback");
  });
});
