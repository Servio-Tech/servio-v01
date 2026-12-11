import test from "node:test";
import assert from "node:assert/strict";
import { getMenuDesign, MENU_DESIGNS } from "./menuDesign.js";

test("all ten templates are available with starter/pro tiers", () => {
  assert.equal(Object.keys(MENU_DESIGNS).length, 10);
  assert.equal(Object.values(MENU_DESIGNS).filter((design) => design.tier === "starter").length, 5);
  assert.equal(Object.values(MENU_DESIGNS).filter((design) => design.tier === "pro").length, 5);
});

test("legacy id is used only when style is missing or invalid", () => {
  assert.equal(getMenuDesign({ id: "bars" }).style, "bars");
  assert.equal(getMenuDesign({ id: "bars", style: "current" }).style, "current");
});

test("template presets expose complete customer experience properties", () => {
  for (const design of Object.values(MENU_DESIGNS)) {
    assert.ok(["top", "bottom"].includes(design.navPlacement));
    assert.ok(["filled", "outline", "soft"].includes(design.buttonVariant));
    assert.ok(["filled", "outline"].includes(design.iconVariant));
    assert.ok(design.primaryColor.startsWith("#"));
    assert.ok(design.secondaryColor.startsWith("#"));
  }
});

test("custom identity language is preserved while selecting a template", () => {
  const design = getMenuDesign({ style: "garden", primaryColor: "#123456", secondaryColor: "#FAFAFA", buttonVariant: "outline", iconVariant: "filled", logoPlacement: "center", storeNameVisible: true });
  assert.equal(design.style, "garden");
  assert.equal(design.primaryColor, "#123456");
  assert.equal(design.secondaryColor, "#FAFAFA");
  assert.equal(design.buttonVariant, "outline");
  assert.equal(design.iconVariant, "filled");
  assert.equal(design.logoPlacement, "center");
});
