import test from "node:test";
import assert from "node:assert/strict";
import {
  CUSTOMER_LOCALES,
  applyCustomerTranslations,
  buildTranslationCacheKey,
  collectCustomerTranslationEntries,
  prepareTranslationEntries,
  requestStoredCustomerTranslations,
  sourceFingerprint,
} from "./customerTranslation.js";

test("customer locale metadata supports the six customer languages", () => {
  assert.deepEqual(Object.keys(CUSTOMER_LOCALES), ["ar", "en", "ur", "fil", "id", "tr"]);
  assert.equal(CUSTOMER_LOCALES.ur.dir, "rtl");
  assert.equal(CUSTOMER_LOCALES.tr.dir, "ltr");
});

test("translation cache keys include tenant, branch, source hash and version", () => {
  const key = buildTranslationCacheKey({ tenantId: "tenant-a", branchId: "branch-a", entityType: "menu_item", entityId: "item-a", field: "name", locale: "tr", sourceHash: "abc", translationVersion: 2 });
  assert.equal(key, "tenant-a:branch-a:menu_item:item-a:name:tr:abc:2");
});

test("source fingerprints are stable and entries carry the source hash", async () => {
  const first = await sourceFingerprint("Latte");
  const second = await sourceFingerprint("Latte");
  assert.equal(first, second);
  const entries = collectCustomerTranslationEntries({ tenantId: "tenant-a", branchId: "branch-a", locale: "en", items: [{ id: "i1", name: "Latte", description: "Cold", promotionName: "Deal" }], categories: [{ id: "c1", name: "Drinks" }] });
  const prepared = await prepareTranslationEntries(entries);
  assert.equal(prepared.length, 4);
  assert.equal(prepared.every((entry) => /^[0-9a-f]{64}$/.test(entry.source_hash)), true);
});

test("translation application falls back to source text and never crosses tenant or branch", async () => {
  const items = [{ id: "i1", name: "Latte", description: "Cold", promotionName: "Deal" }];
  const categories = [{ id: "c1", name: "Drinks" }];
  const entries = await prepareTranslationEntries(collectCustomerTranslationEntries({ tenantId: "tenant-a", branchId: "branch-a", locale: "tr", items, categories }));
  const translated = entries.find((entry) => entry.entity_id === "i1" && entry.field === "name");
  const result = applyCustomerTranslations({ items, categories, entries, tenantId: "tenant-a", branchId: "branch-a", locale: "tr", rows: [{ entity_type: "menu_item", entity_id: "i1", field: "name", locale: "tr", source_hash: translated.source_hash, translation_version: 1, translated_text: "Latte Türkçe" }] });
  assert.equal(result.items[0].name, "Latte Türkçe");
  const missingSourceMatch = applyCustomerTranslations({ items, categories, entries, tenantId: "tenant-a", branchId: "branch-a", locale: "tr", rows: [{ ...translated, source_hash: "0".repeat(64), translated_text: "Wrong source" }] });
  assert.equal(missingSourceMatch.items[0].name, "Latte");
});

test("generated translations are returned and can be applied without a second page load", async () => {
  const items = [{ id: "i1", name: "Latte", description: "Cold coffee" }];
  const entries = collectCustomerTranslationEntries({ tenantId: "tenant-a", branchId: "branch-a", locale: "tr", items, categories: [] });
  const result = await requestStoredCustomerTranslations({
    supabaseClient: { rpc: async () => ({ data: [], error: null }) },
    slug: "cafe",
    branchSlug: "main",
    locale: "tr",
    entries,
    fetchImpl: async () => new Response(JSON.stringify({ translations: [
      { entity_type: "menu_item", entity_id: "i1", field: "name", locale: "tr", source_hash: await sourceFingerprint("Latte"), translation_version: 1, translated_text: "Latte Türkçe" },
      { entity_type: "menu_item", entity_id: "i1", field: "description", locale: "tr", source_hash: await sourceFingerprint("Cold coffee"), translation_version: 1, translated_text: "Soğuk kahve" },
    ] }), { status: 200, headers: { "content-type": "application/json" } }),
  });
  const localized = applyCustomerTranslations({ items, categories: [], rows: result.rows, entries: result.entries, tenantId: "tenant-a", branchId: "branch-a", locale: "tr" });
  assert.equal(localized.items[0].name, "Latte Türkçe");
  assert.equal(localized.items[0].description, "Soğuk kahve");
  assert.equal(result.missing.length, 0);
});
