import test from "node:test";
import assert from "node:assert/strict";
import { getCategoryName, getMenuItemDescription, getMenuItemName } from "./localizedMenuText.js";

test("uses reviewed English menu text when the customer selects English", () => {
  const item = { name: "كفتة", name_en: "Kofta", description: "مع أرز", description_en: "Served with rice" };
  assert.equal(getMenuItemName(item, "en"), "Kofta");
  assert.equal(getMenuItemDescription(item, "en"), "Served with rice");
});

test("falls back to Arabic menu text when English is missing or Arabic is selected", () => {
  const item = { name: "كفتة", name_en: "", description: "مع أرز", description_en: null };
  assert.equal(getMenuItemName(item, "en"), "كفتة");
  assert.equal(getMenuItemDescription(item, "en"), "مع أرز");
  assert.equal(getMenuItemName(item, "ar"), "كفتة");
});

test("category translation follows the same fallback rule", () => {
  assert.equal(getCategoryName({ name: "مشويات", name_en: "Grills" }, "en"), "Grills");
  assert.equal(getCategoryName({ name: "مشويات" }, "en"), "مشويات");
});
