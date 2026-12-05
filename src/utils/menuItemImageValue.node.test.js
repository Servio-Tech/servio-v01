import test from "node:test";
import assert from "node:assert/strict";
import { resolveMenuItemImageForSave } from "./menuItemImageValue.js";

test("preserves the existing item image when no replacement was selected", () => {
  const existingImage = "https://project.supabase.co/storage/v1/object/public/menu-item-images/item.webp";
  assert.equal(resolveMenuItemImageForSave("", existingImage), existingImage);
});

test("uses a newly selected image ahead of the existing image", () => {
  const replacement = "https://project.supabase.co/storage/v1/object/public/menu-item-images/new.webp";
  assert.equal(resolveMenuItemImageForSave(replacement, "old.webp"), replacement);
});

test("uses the standard placeholder only when neither image exists", () => {
  assert.equal(resolveMenuItemImageForSave("", ""), "/logo-icon.webp");
});
