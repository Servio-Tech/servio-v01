import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import OrderItemCard from "./OrderItemCard";
import { useOrders } from "../../../context/OrdersContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useStore } from "../../../context/StoreInfoContext";

jest.mock("../../../context/OrdersContext", () => ({ useOrders: jest.fn() }));
jest.mock("../../../context/LanguageContext", () => ({ useLanguage: jest.fn() }));
jest.mock("../../../context/StoreInfoContext", () => ({ useStore: jest.fn() }));
jest.mock("../../manager-dashboard/orders/OrderPill", () => ({ __esModule: true, default: () => null }));

const updateOrderStatus = jest.fn();
const updateOrderPaymentStatus = jest.fn();

const makeOrder = (overrides = {}) => ({
  id: "order-1",
  order_number: 17,
  table_number: "طاولة 4",
  status: "awaiting_payment",
  payment_status: "unpaid",
  payment_method: null,
  total_price: 12.5,
  items: [{ id: "item-1", name: "وجبة", quantity: 1, price: 12.5 }],
  created_at: new Date("2026-10-31T08:00:00.000Z"),
  ...overrides,
});

const choosePaymentMethod = async (label) => {
  fireEvent.click(screen.getByRole("button", { name: "تسجيل السداد" }));
  expect(await screen.findByText("تسجيل سداد الطلب")).toBeTruthy();
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "طريقة الدفع" }));
  fireEvent.click(screen.getByRole("option", { name: label }));
};

beforeEach(() => {
  jest.clearAllMocks();
  useOrders.mockReturnValue({ updateOrderStatus, updateOrderPaymentStatus });
  useLanguage.mockReturnValue({ language: "ar", t: (key) => key });
  useStore.mockReturnValue({ storeInfo: { currency: "SAR" } });
  updateOrderPaymentStatus.mockResolvedValue({ data: { id: "order-1", payment_status: "paid" }, error: null });
  updateOrderStatus.mockResolvedValue({ data: { id: "order-1" }, error: null });
});

test("يسجل السداد فور اختيار الطريقة من النافذة دون زر تأكيد إضافي", async () => {
  render(<OrderItemCard order={makeOrder({ status: "preparing", payment_method: "cash" })} />);

  await choosePaymentMethod("نقد");
  await waitFor(() => expect(updateOrderPaymentStatus).toHaveBeenCalledWith("order-1", "paid", { method: "cash" }));
  expect(updateOrderStatus).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "تأكيد السداد" })).toBeNull();
});

test("يوفر خيار غير محدد ويسجله مدفوعًا دون اختلاق طريقة دفع", async () => {
  render(<OrderItemCard order={makeOrder({ status: "ready" })} />);

  await choosePaymentMethod("غير محدد");
  await waitFor(() => expect(updateOrderPaymentStatus).toHaveBeenCalledWith("order-1", "paid", { method: "unspecified" }));
  expect(updateOrderStatus).not.toHaveBeenCalled();
});

test("يبقي الطلب المسلّم غير المدفوع قابلًا للتحصيل دون تغيير حالة التسليم عند السداد", async () => {
  render(<OrderItemCard order={makeOrder({ status: "served", payment_status: "unpaid" })} />);

  expect(screen.getByText("تم التسليم — بانتظار السداد")).toBeTruthy();
  await choosePaymentMethod("شبكة/بطاقة");
  await waitFor(() => expect(updateOrderPaymentStatus).toHaveBeenCalledWith("order-1", "paid", { method: "card" }));
  expect(updateOrderStatus).not.toHaveBeenCalled();
});

test("يعرض إجراء استلام الطلب الجاهز حتى عندما يكون غير مدفوع", async () => {
  render(<OrderItemCard order={makeOrder({ status: "ready", payment_status: "unpaid" })} />);

  expect(screen.getByRole("button", { name: "received" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "تسجيل السداد" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "received" }));
  await waitFor(() => expect(updateOrderStatus).toHaveBeenCalledWith("order-1", "served"));
  expect(updateOrderPaymentStatus).not.toHaveBeenCalled();
});

test("يعيد تفعيل إجراء بدء التحضير ويعرض خطأ عند فشل تحديث الحالة", async () => {
  updateOrderStatus.mockRejectedValueOnce(new Error("network unavailable"));
  render(<OrderItemCard order={makeOrder({ status: "pending" })} />);

  const startButton = screen.getByRole("button", { name: "بدء التحضير" });
  fireEvent.click(startButton);

  expect(await screen.findByText("تعذر تحديث حالة الطلب. تحقق من الاتصال ثم أعد المحاولة.")).toBeTruthy();
  expect(startButton.disabled).toBe(false);
});
