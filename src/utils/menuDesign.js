export const MENU_DESIGN_DEFAULT = {
  style: "current",
  filterMode: "tabs",
};

export const MENU_DESIGNS = {
  current: {
    id: "current",
    navPlacement: "bottom",
    filterMode: "tabs",
    showHero: true,
    showInlineSearch: true,
    density: "grid",
  },
  bars: {
    id: "bars",
    navPlacement: "bottom",
    filterMode: "tabs",
    showHero: true,
    showInlineSearch: true,
    density: "list",
  },
  cards: {
    id: "cards",
    navPlacement: "top",
    filterMode: "drawer",
    showHero: false,
    showInlineSearch: false,
    density: "immersive",
  },
};

export function normalizeMenuDesign(value) {
  const style = MENU_DESIGNS[value?.style] ? value.style : MENU_DESIGN_DEFAULT.style;
  const spec = MENU_DESIGNS[style];
  return {
    ...MENU_DESIGN_DEFAULT,
    ...value,
    style,
    navPlacement: spec.navPlacement,
    filterMode: spec.filterMode,
  };
}

export function getMenuDesign(value) {
  const normalized = normalizeMenuDesign(value);
  return { ...MENU_DESIGNS[normalized.style], ...normalized };
}
