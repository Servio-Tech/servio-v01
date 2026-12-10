const cents = (value) => Math.round(Number(value || 0) * 100);

const parseDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const promotionItems = (promotion) => Array.isArray(promotion?.menu_promotion_items)
  ? promotion.menu_promotion_items
  : [];

const promotionSortValue = (promotion) => ({
  startsAt: parseDate(promotion?.starts_at)?.getTime() || 0,
  createdAt: parseDate(promotion?.created_at)?.getTime() || 0,
});

const isWithinPromotion = (promotion, orderDate) => {
  const startsAt = parseDate(promotion?.starts_at);
  const endsAt = parseDate(promotion?.ends_at);
  return Boolean(startsAt && endsAt && orderDate >= startsAt && orderDate < endsAt);
};

const itemId = (item) => String(item?.id || item?.menu_item_id || "");

const findPromotionMatch = (item, orderDate, promotions) => {
  const id = itemId(item);
  if (!id || !orderDate) return null;

  const candidates = promotions
    .filter((promotion) => promotion?.enabled !== false && isWithinPromotion(promotion, orderDate))
    .map((promotion) => {
      const entry = promotionItems(promotion).find((candidate) => (
        String(candidate?.menu_item_id || "") === id
        && cents(candidate?.sale_price) === cents(item?.price)
      ));
      return entry ? { promotion, entry } : null;
    })
    .filter(Boolean)
    .sort((left, right) => {
      const leftSort = promotionSortValue(left.promotion);
      const rightSort = promotionSortValue(right.promotion);
      return rightSort.startsAt - leftSort.startsAt || rightSort.createdAt - leftSort.createdAt;
    });

  return candidates[0] || null;
};

const emptyMetrics = (promotion) => ({
  promotionId: promotion.id,
  beneficiaryOrderIds: new Set(),
  orderedUnits: 0,
  discountedRevenue: 0,
  savings: 0,
});

/**
 * Attributes paid, non-cancelled order lines to the active promotion that
 * supplied the matching sale price at order time.
 */
export function calculatePromotionAnalytics(promotions = [], orders = []) {
  const metrics = new Map(promotions.map((promotion) => [promotion.id, emptyMetrics(promotion)]));

  orders.forEach((order) => {
    if (order?.payment_status !== "paid" || order?.status === "cancelled") return;
    const orderDate = parseDate(order?.created_at);
    if (!orderDate || !Array.isArray(order?.items)) return;

    order.items.forEach((item) => {
      const match = findPromotionMatch(item, orderDate, promotions);
      if (!match) return;

      const promotionMetrics = metrics.get(match.promotion.id);
      if (!promotionMetrics) return;
      const quantity = Math.max(0, Number(item?.quantity || 0));
      if (!Number.isFinite(quantity) || quantity <= 0) return;

      promotionMetrics.beneficiaryOrderIds.add(order.id);
      promotionMetrics.orderedUnits += quantity;
      promotionMetrics.discountedRevenue += Number(item.price || 0) * quantity;
      promotionMetrics.savings += Math.max(0, Number(match.entry.original_price || 0) - Number(item.price || 0)) * quantity;
    });
  });

  const byPromotion = Object.fromEntries([...metrics.entries()].map(([promotionId, value]) => [promotionId, {
    promotionId,
    beneficiaryOrders: value.beneficiaryOrderIds.size,
    orderedUnits: value.orderedUnits,
    discountedRevenue: value.discountedRevenue,
    savings: value.savings,
  }]));

  const beneficiaryOrderIds = new Set();
  let orderedUnits = 0;
  let discountedRevenue = 0;
  let savings = 0;
  metrics.forEach((value) => {
    value.beneficiaryOrderIds.forEach((orderId) => beneficiaryOrderIds.add(orderId));
    orderedUnits += value.orderedUnits;
    discountedRevenue += value.discountedRevenue;
    savings += value.savings;
  });

  return {
    byPromotion,
    summary: {
      beneficiaryOrders: beneficiaryOrderIds.size,
      orderedUnits,
      discountedRevenue,
      savings,
    },
  };
}
