export function localizedText(value, language, englishKey) {
  if (language === "en" && String(value?.[englishKey] || "").trim()) return String(value[englishKey]).trim();
  return String(value?.name || value?.description || "").trim();
}

export function getMenuItemName(item, language) {
  return language === "en" && String(item?.name_en || "").trim()
    ? String(item.name_en).trim()
    : String(item?.name || "").trim();
}

export function getMenuItemDescription(item, language) {
  return language === "en" && String(item?.description_en || "").trim()
    ? String(item.description_en).trim()
    : String(item?.description || "").trim();
}

export function getCategoryName(category, language) {
  return language === "en" && String(category?.name_en || "").trim()
    ? String(category.name_en).trim()
    : String(category?.name || "").trim();
}
