import test from "node:test";
import assert from "node:assert/strict";
import { calculatePromotionAnalytics } from "./promotionAnalytics.js";

const promotion = (overrides = {}) => ({
  id: "promo-1",
  name: "عرض القهوة",
  starts_at: "2026-12-01T00:00:00.000Z",
  ends_at: "2026-12-31T00:00:00.000Z",
  enabled: true,
  created_at: "2026-12-01T00:00:00.000Z",
  menu_promotion_items: [{ menu_item_id: "coffee", original_price: 10, sale_price: 8 }],
  ...overrides,
});

test("يحتسب المستفيدين والكمية والإيراد والوفر من الطلبات المدفوعة داخل فترة العرض", () => {
  const result = calculatePromotionAnalytics([promotion()], [
    {
      id: "order-1",
      status: "served",
      payment_status: "paid",
      created_at: "2026-12-05T12:00:00.000Z",
      items: [{ id: "coffee", price: 8, quantity: 2 }],
    },
    {
      id: "order-2",
      status: "served",
      payment_status: "unpaid",
      created_at: "2026-12-06T12:00:00.000Z",
      items: [{ id: "coffee", price: 8, quantity: 5 }],
    },
    {
      id: "order-3",
      status: "cancelled",
      payment_status: "paid",
      created_at: "2026-12-07T12:00:00.000Z",
      items: [{ id: "coffee", price: 8, quantity: 5 }],
    },
    {
      id: "order-4",
      status: "served",
      payment_status: "paid",
      created_at: "2027-01-01T12:00:00.000Z",
      items: [{ id: "coffee", price: 8, quantity: 5 }],
    },
  ]);

  assert.deepEqual(result.byPromotion["promo-1"], {
    promotionId: "promo-1",
    beneficiaryOrders: 1,
    orderedUnits: 2,
    discountedRevenue: 16,
    savings: 4,
  });
  assert.deepEqual(result.summary, {
    beneficiaryOrders: 1,
    orderedUnits: 2,
    discountedRevenue: 16,
    savings: 4,
  });
});

test("ينسب السطر إلى العرض الأحدث عند تداخل عرضين بالسعر نفسه ولا يكرر المستفيد", () => {
  const older = promotion({ id: "promo-old", starts_at: "2026-12-01T00:00:00.000Z" });
  const newer = promotion({ id: "promo-new", starts_at: "2026-12-05T00:00:00.000Z" });
  const result = calculatePromotionAnalytics([older, newer], [{
    id: "order-1",
    status: "served",
    payment_status: "paid",
    created_at: "2026-12-06T12:00:00.000Z",
    items: [{ menu_item_id: "coffee", price: 8, quantity: 1 }],
  }]);

  assert.equal(result.byPromotion["promo-old"].beneficiaryOrders, 0);
  assert.equal(result.byPromotion["promo-new"].beneficiaryOrders, 1);
  assert.equal(result.summary.beneficiaryOrders, 1);
});
