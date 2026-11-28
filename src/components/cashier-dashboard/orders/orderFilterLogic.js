const LIVE_ORDER_STATUSES = new Set(["pending", "preparing", "ready", "awaiting_payment"]);
const PAYMENT_DUE_STATUSES = new Set(["pending", "preparing", "ready", "awaiting_payment", "served"]);

export const ORDER_AGE_FILTERS = [
  { value: "all", minutes: null },
  { value: "3", minutes: 3 },
  { value: "5", minutes: 5 },
  { value: "10", minutes: 10 },
  { value: "15", minutes: 15 },
];

// `awaiting_payment` is retained only as a legacy status. Older versions used it
// for orders that were ready but unpaid; new orders keep fulfillment and payment separate.
export function getFulfillmentStatus(order) {
  return order?.status === "awaiting_payment" ? "ready" : order?.status;
}

export function isPaymentDue(order) {
  return order?.payment_status !== "paid";
}

const hasUsableItems = (order) => (
  Array.isArray(order?.items) &&
  order.items.length > 0 &&
  order.items.every((item) => item && String(item.name || "").trim() && item.quantity != null && item.price != null)
);

const isActiveOrder = (order) => {
  if (!order) return false;
  if (LIVE_ORDER_STATUSES.has(order.status)) return !order.is_completed;
  // Fulfilled but unpaid orders remain in the cashier queue until collected.
  return order.status === "served" && isPaymentDue(order);
};

export function getActiveCashierOrders(orders = []) {
  return orders.filter((order) => isActiveOrder(order) && hasUsableItems(order));
}

export function matchesCashierOrderStatus(order, statusFilter = "all") {
  if (statusFilter === "all") return true;
  if (statusFilter === "payment_due") {
    return PAYMENT_DUE_STATUSES.has(order?.status) && isPaymentDue(order);
  }
  return getFulfillmentStatus(order) === statusFilter;
}

export function matchesCashierOrderAge(order, ageFilter = "all", now = Date.now()) {
  if (ageFilter === "all" || ageFilter == null || ageFilter === "") return true;
  const minutes = Number(ageFilter);
  if (!Number.isFinite(minutes) || minutes < 0) return false;
  const createdAt = new Date(order?.created_at).getTime();
  return Number.isFinite(createdAt) && now - createdAt >= minutes * 60_000;
}

export function filterCashierOrders(orders = [], statusFilter = "all", ageFilter = "all", now = Date.now()) {
  return getActiveCashierOrders(orders).filter((order) => (
    matchesCashierOrderStatus(order, statusFilter) && matchesCashierOrderAge(order, ageFilter, now)
  ));
}

export function sortCashierOrdersByPriority(orders = []) {
  const priority = (order) => {
    if (order.status === "pending") return 0;
    if (order.status === "preparing") return 1;
    if (order.status === "served" && isPaymentDue(order)) return 2;
    if (order.status === "awaiting_payment" || (order.status === "ready" && isPaymentDue(order))) return 3;
    return 4;
  };
  return [...orders].sort((a, b) => {
    const priorityDifference = priority(a) - priority(b);
    if (priorityDifference) return priorityDifference;
    const aCreatedAt = Date.parse(a.created_at || "");
    const bCreatedAt = Date.parse(b.created_at || "");
    const aTime = Number.isFinite(aCreatedAt) ? aCreatedAt : Number.MAX_SAFE_INTEGER;
    const bTime = Number.isFinite(bCreatedAt) ? bCreatedAt : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });
}

export function getCashierOrderStatusCounts(orders = []) {
  const active = getActiveCashierOrders(orders);
  return {
    all: active.length,
    pending: active.filter((order) => matchesCashierOrderStatus(order, "pending")).length,
    preparing: active.filter((order) => matchesCashierOrderStatus(order, "preparing")).length,
    ready: active.filter((order) => matchesCashierOrderStatus(order, "ready")).length,
    payment_due: active.filter((order) => matchesCashierOrderStatus(order, "payment_due")).length,
  };
}
