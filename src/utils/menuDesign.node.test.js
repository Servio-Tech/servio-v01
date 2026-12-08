import test from "node:test";
import assert from "node:assert/strict";
import { getMenuDesign, MENU_DESIGNS } from "./menuDesign.js";

test("a selected classic style discards stale immersive fields and legacy card id", () => {
  const design = getMenuDesign({
    id: "cards",
    style: "current",
    density: "immersive",
    showHero: false,
    filterMode: "drawer",
    navPlacement: "top",
    showInlineSearch: false,
  });

  assert.deepEqual(design, { ...MENU_DESIGNS.current, style: "current" });
});

test("a selected immersive style restores its preset despite stale grid fields", () => {
  const design = getMenuDesign({
    id: "current",
    style: "cards",
    density: "grid",
    showHero: true,
    filterMode: "drawer",
    navPlacement: "top",
    showInlineSearch: true,
  });

  assert.deepEqual(design, { ...MENU_DESIGNS.cards, style: "cards" });
});

test("changing a template also resets its id and all design-specific settings", () => {
  const previousDesign = getMenuDesign({ style: "bars" });
  const nextDesign = getMenuDesign({ ...previousDesign, style: "cards" });

  assert.deepEqual(nextDesign, { ...MENU_DESIGNS.cards, style: "cards" });
});

test("legacy id is used only when style is missing or invalid", () => {
  assert.deepEqual(
    getMenuDesign({ id: "bars" }),
    { ...MENU_DESIGNS.bars, style: "bars" },
  );
  assert.deepEqual(
    getMenuDesign({ id: "bars", style: "current" }),
    { ...MENU_DESIGNS.current, style: "current" },
  );
});
