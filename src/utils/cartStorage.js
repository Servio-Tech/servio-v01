export const getCartStorageKey = (slug, branchSlug, publicBranchSlug, tableNumber) => {
  const tenantPart = encodeURIComponent(String(slug || "app").trim().toLowerCase());
  const branchPart = encodeURIComponent(String(branchSlug || publicBranchSlug || "main").trim().toLowerCase());
  const tablePart = encodeURIComponent(String(tableNumber || "none").trim().toLowerCase());
  return `servio.cart.v3:${tenantPart}:${branchPart}:${tablePart}`;
};
