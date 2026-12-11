export const MENU_DESIGN_DEFAULT = {
  style: "current",
  filterMode: "tabs",
  primaryColor: "#D9531E",
  secondaryColor: "#FFF8F0",
  buttonVariant: "filled",
  iconVariant: "outline",
  logoPlacement: "leading",
  storeNameVisible: true,
};

export const MENU_DESIGNS = {
  current: { id: "current", tier: "starter", labelAr: "الشبكة الدافئة", labelEn: "Warm grid", navPlacement: "bottom", filterMode: "tabs", showHero: true, showInlineSearch: true, density: "grid", buttonVariant: "filled", iconVariant: "outline", logoPlacement: "leading", primaryColor: "#D9531E", secondaryColor: "#FFF8F0", descriptionAr: "شبكة متوازنة للمنيو المتنوع والطلب اليومي." },
  bars: { id: "bars", tier: "starter", labelAr: "القائمة السريعة", labelEn: "Quick list", navPlacement: "bottom", filterMode: "tabs", showHero: true, showInlineSearch: true, density: "list", buttonVariant: "outline", iconVariant: "outline", logoPlacement: "leading", primaryColor: "#E0A458", secondaryColor: "#1E2226", descriptionAr: "صفوف واضحة للمقارنة والطلب المتكرر." },
  cards: { id: "cards", tier: "starter", labelAr: "البطاقات الغامرة", labelEn: "Immersive cards", navPlacement: "top", filterMode: "drawer", showHero: true, showInlineSearch: false, density: "immersive", buttonVariant: "filled", iconVariant: "filled", logoPlacement: "center", primaryColor: "#F2A65A", secondaryColor: "#231A16", descriptionAr: "صور أكبر وقصة بصرية تقود تجربة العميل." },
  atelier: { id: "atelier", tier: "starter", labelAr: "استوديو هادئ", labelEn: "Quiet atelier", navPlacement: "top", filterMode: "tabs", showHero: true, showInlineSearch: true, density: "editorial", buttonVariant: "outline", iconVariant: "outline", logoPlacement: "center", primaryColor: "#7A5C45", secondaryColor: "#F2EADF", descriptionAr: "توزيع تحريري هادئ بعناوين كبيرة ومساحات تنفس." },
  signal: { id: "signal", tier: "starter", labelAr: "إشارة الطلب", labelEn: "Order signal", navPlacement: "bottom", filterMode: "tabs", showHero: false, showInlineSearch: true, density: "list", buttonVariant: "filled", iconVariant: "filled", logoPlacement: "leading", primaryColor: "#A7D129", secondaryColor: "#162018", descriptionAr: "إيقاع عملي عالي الوضوح مع إبراز الإجراء الأساسي." },
  garden: { id: "garden", tier: "pro", labelAr: "حديقة الموسم", labelEn: "Season garden", navPlacement: "top", filterMode: "tabs", showHero: true, showInlineSearch: true, density: "grid", buttonVariant: "soft", iconVariant: "outline", logoPlacement: "center", primaryColor: "#5D8C67", secondaryColor: "#F3F1E7", descriptionAr: "واجهة طبيعية دافئة للأطباق الموسمية والمشاركة." },
  noir: { id: "noir", tier: "pro", labelAr: "نوكتورن", labelEn: "Nocturne", navPlacement: "top", filterMode: "drawer", showHero: true, showInlineSearch: false, density: "immersive", buttonVariant: "outline", iconVariant: "filled", logoPlacement: "leading", primaryColor: "#B7A3FF", secondaryColor: "#171522", descriptionAr: "طابع ليلي جريء بأزرار Outline ومؤشرات مضيئة." },
  market: { id: "market", tier: "pro", labelAr: "السوق المفتوح", labelEn: "Open market", navPlacement: "bottom", filterMode: "tabs", showHero: false, showInlineSearch: true, density: "grid", buttonVariant: "filled", iconVariant: "filled", logoPlacement: "leading", primaryColor: "#F47B4A", secondaryColor: "#FFF0E5", descriptionAr: "بطاقات سريعة وحركة مرحة دون إخفاء وظائف الطلب." },
  mono: { id: "mono", tier: "pro", labelAr: "كاونتر مونو", labelEn: "Mono counter", navPlacement: "top", filterMode: "tabs", showHero: false, showInlineSearch: true, density: "list", buttonVariant: "outline", iconVariant: "outline", logoPlacement: "center", primaryColor: "#111111", secondaryColor: "#F1F1ED", descriptionAr: "نظام أحادي حاد، كثيف، ومناسب للعلامات الواثقة." },
  terrace: { id: "terrace", tier: "pro", labelAr: "ملاحظات التراس", labelEn: "Terrace notes", navPlacement: "bottom", filterMode: "tabs", showHero: true, showInlineSearch: true, density: "editorial", buttonVariant: "soft", iconVariant: "outline", logoPlacement: "leading", primaryColor: "#C77870", secondaryColor: "#FFF7F2", descriptionAr: "إحساس تحريري ناعم يشبه دفتر الملاحظات." },
};

export function normalizeMenuDesign(value) {
  const raw = value || {};
  const style = MENU_DESIGNS[raw.style] ? raw.style : MENU_DESIGNS[raw.id] ? raw.id : MENU_DESIGN_DEFAULT.style;
  const spec = MENU_DESIGNS[style];
  const custom = {};
  ["primaryColor", "secondaryColor", "buttonVariant", "iconVariant", "logoPlacement", "storeNameVisible"].forEach((key) => { if (raw[key] !== undefined) custom[key] = raw[key]; });
  return { ...spec, ...custom, id: style, style, storeNameVisible: custom.storeNameVisible !== false };
}

export function getMenuDesign(value) {
  return normalizeMenuDesign(value);
}
