export const CUSTOMER_LOCALES = Object.freeze({
  ar: { label: "العربية", target: "Arabic", dir: "rtl", intl: "ar-SA" },
  en: { label: "English", target: "English", dir: "ltr", intl: "en-SA" },
  ur: { label: "اردو", target: "Urdu", dir: "rtl", intl: "ur-PK" },
  fil: { label: "Filipino", target: "Filipino", dir: "ltr", intl: "fil-PH" },
  id: { label: "Bahasa Indonesia", target: "Indonesian", dir: "ltr", intl: "id-ID" },
  tr: { label: "Türkçe", target: "Turkish", dir: "ltr", intl: "tr-TR" },
});

export function normalizeCustomerLocale(value, fallback = "ar") {
  const raw = String(value || "").trim().toLowerCase().replace(/_/g, "-");
  const language = raw.split("-")[0];
  return Object.prototype.hasOwnProperty.call(CUSTOMER_LOCALES, language) ? language : fallback;
}

export function customerLocale(language) {
  return CUSTOMER_LOCALES[normalizeCustomerLocale(language)].intl;
}

export function customerLocaleDirection(language) {
  return CUSTOMER_LOCALES[normalizeCustomerLocale(language)].dir;
}

export async function sourceFingerprint(value) {
  const text = String(value ?? "");
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `${(hash >>> 0).toString(16).padStart(8, "0")}${text.length.toString(16).padStart(56, "0")}`;
}

export function buildTranslationCacheKey({ tenantId, branchId, entityType, entityId, field, locale, sourceHash, translationVersion = 1 }) {
  return [tenantId, branchId, entityType, entityId, field, normalizeCustomerLocale(locale), sourceHash, translationVersion].map((part) => String(part ?? "")).join(":");
}

export function collectCustomerTranslationEntries({ tenantId, branchId, locale, items = [], categories = [] }) {
  const entries = [];
  const add = (entityType, entityId, field, value) => {
    if (value == null || String(value).trim() === "") return;
    entries.push({ tenant_id: tenantId, branch_id: branchId, entity_type: entityType, entity_id: String(entityId), field, locale, source_text: String(value), translation_version: 1 });
  };
  items.forEach((item) => {
    add("menu_item", item.id, "name", item.name);
    add("menu_item", item.id, "description", item.description);
    add("promotion", item.id, "label", item.promotionName);
  });
  categories.forEach((category) => add("category", category.id, "name", category.name));
  return entries;
}

export async function prepareTranslationEntries(entries) {
  return Promise.all(entries.map(async (entry) => ({ ...entry, source_hash: await sourceFingerprint(entry.source_text) })));
}

export function applyCustomerTranslations({ items = [], categories = [], rows = [], entries = [], tenantId, branchId, locale }) {
  const translations = new Map(rows.map((row) => [buildTranslationCacheKey({ tenantId, branchId, entityType: row.entity_type, entityId: row.entity_id, field: row.field, locale: row.locale, sourceHash: row.source_hash, translationVersion: row.translation_version }), row.translated_text]));
  const localized = (entityType, entityId, field, source) => {
    const text = String(source ?? "");
    if (!text) return source;
    const entry = entries.find((candidate) => candidate.entity_type === entityType && String(candidate.entity_id) === String(entityId) && candidate.field === field && normalizeCustomerLocale(candidate.locale) === normalizeCustomerLocale(locale));
    const row = entry && rows.find((candidate) => candidate.entity_type === entityType && String(candidate.entity_id) === String(entityId) && candidate.field === field && normalizeCustomerLocale(candidate.locale) === normalizeCustomerLocale(locale) && candidate.source_hash === entry.source_hash);
    return row ? translations.get(buildTranslationCacheKey({ tenantId, branchId, entityType, entityId, field, locale, sourceHash: entry.source_hash, translationVersion: row.translation_version })) || source : source;
  };
  const localizedItems = items.map((item) => ({ ...item, name: localized("menu_item", item.id, "name", item.name), description: localized("menu_item", item.id, "description", item.description), promotionName: localized("promotion", item.id, "label", item.promotionName), source_name: item.name, source_description: item.description }));
  const localizedCategories = categories.map((category) => ({ ...category, name: localized("category", category.id, "name", category.name), source_name: category.name }));
  return { items: localizedItems, categories: localizedCategories };
}

export async function requestStoredCustomerTranslations({ supabaseClient, slug, branchSlug, locale, entries, fetchImpl = fetch }) {
  const prepared = await prepareTranslationEntries(entries);
  const rpcEntries = prepared.map(({ entity_type, entity_id, field, locale: entryLocale, source_hash, translation_version }) => ({ entity_type, entity_id, field, locale: entryLocale, source_hash, translation_version }));
  const { data = [], error } = await supabaseClient.rpc("get_public_customer_translations", { p_slug: slug, p_branch_slug: branchSlug || "", p_locale: locale, p_entries: rpcEntries });
  if (error) return { rows: [], missing: prepared, entries: prepared };
  const found = new Set(data.map((row) => buildTranslationCacheKey({ tenantId: entries[0]?.tenant_id, branchId: entries[0]?.branch_id, entityType: row.entity_type, entityId: row.entity_id, field: row.field, locale: row.locale, sourceHash: row.source_hash, translationVersion: row.translation_version })));
  const missing = prepared.filter((entry) => !found.has(buildTranslationCacheKey({ tenantId: entry.tenant_id, branchId: entry.branch_id, entityType: entry.entity_type, entityId: entry.entity_id, field: entry.field, locale: entry.locale, sourceHash: entry.source_hash, translationVersion: entry.translation_version })));
  if (missing.length) {
    try {
      const response = await fetchImpl("/api/customer-translations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ slug, branch_slug: branchSlug || "", locale, entries: missing.map(({ tenant_id, branch_id, ...entry }) => entry) }),
      });
      if (response.ok && response.headers.get("content-type")?.includes("application/json")) {
        const generated = await response.json();
        if (Array.isArray(generated.translations)) data.push(...generated.translations);
      }
    } catch {
      // The source text remains visible when the translation service is unavailable.
    }
  }
  return { rows: data, missing: missing.filter((entry) => !data.some((row) => row.entity_type === entry.entity_type && String(row.entity_id) === String(entry.entity_id) && row.field === entry.field && row.source_hash === entry.source_hash)), entries: prepared };
}
