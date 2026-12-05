import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";
import reactPlugin from "@vitejs/plugin-react";

const jsdomPath = process.env.SERVIO_TEST_JSDOM_PATH;
if (!jsdomPath) {
  test("AI checkout tests require external test-only jsdom", { skip: "Set SERVIO_TEST_JSDOM_PATH" }, () => {});
} else {
  const { JSDOM } = await import(pathToFileURL(jsdomPath));
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/chat/cafe/7?branch=main", pretendToBeVisual: true });
  Object.defineProperty(dom.window.crypto, "subtle", { configurable: true, value: webcrypto.subtle });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, Node: dom.window.Node, HTMLElement: dom.window.HTMLElement, MutationObserver: dom.window.MutationObserver, getComputedStyle: dom.window.getComputedStyle, IS_REACT_ACT_ENVIRONMENT: true });
  globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
  globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
  Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
  const React = await import("react");
  const { render, screen, fireEvent, waitFor, cleanup, act } = await import("@testing-library/react");
  const { MemoryRouter, Routes, Route, useLocation, useNavigate } = await import("react-router-dom");
  const h = React.createElement;
  let model;
  const setup = () => {
    model = { orders: [], cleared: false, config: { available: false, required: false }, configError: false, deferred: null, invocations: [] };
    globalThis.__aiCheckoutCart = { cartItems: [{ id: "item-1", name: "برجر سبايسي", quantity: 2, price: 25, selected_addons: [{ name: "جبن" }] }], tableNumber: "7", clearCart: () => { model.cleared = true; } };
    globalThis.__aiCheckoutOrders = { addOrder: async (order) => {
      model.orders.push(order);
      if (model.deferred) await model.deferred;
      return { data: { order_id: "order-1", tracking_token: "a".repeat(64), created_at: new Date().toISOString() } };
    } };
    globalThis.__aiCheckoutClient = { functions: { invoke: async (name, options) => {
      model.invocations.push({ name, body: options.body });
      if (options.body.action === "public-config") return model.configError ? { error: new Error("offline") } : { data: model.config };
      if (options.body.action === "create-checkout") return { data: {
        order_id: "tap-order-1", tracking_token: "b".repeat(64), payment_session_id: "payment-session-1",
        status: "initiated", checkout_url: "https://checkout.tap.company/test", created_at: new Date().toISOString(),
      } };
      throw new Error("no checkout endpoint allowed in this test");
    } } };
  };
  const plugin = {
    name: "ai-checkout-ui-mocks", enforce: "pre",
    resolveId(source) {
      if (source.endsWith("/CartContext")) return "\0ai-checkout-cart";
      if (source.endsWith("/OrdersContext")) return "\0ai-checkout-orders";
      if (source.endsWith("/TenantContext")) return "\0ai-checkout-tenant";
      if (source.endsWith("/BranchContext")) return "\0ai-checkout-branch";
      if (source.endsWith("/LanguageContext")) return "\0ai-checkout-language";
      if (source.endsWith("/MenuContext")) return "\0ai-checkout-menu";
      if (source === "../../supabase") return "\0ai-checkout-supabase";
      if (source === "./CartItemCard") return "\0ai-checkout-cart-item";
      return null;
    },
    load(id) {
      const modules = {
        "\0ai-checkout-cart": "export const useCart = () => globalThis.__aiCheckoutCart",
        "\0ai-checkout-orders": "export const useOrders = () => globalThis.__aiCheckoutOrders",
        "\0ai-checkout-tenant": "export const useTenant = () => ({slug:'cafe',storeInfo:{currency:'SAR'}})",
        "\0ai-checkout-branch": "export const useBranch = () => ({branchSlug:'main'})",
        "\0ai-checkout-language": "export const useLanguage = () => ({language:'en'})",
        "\0ai-checkout-menu": "export const useMenu = () => ({refreshMenu:()=>{}})",
        "\0ai-checkout-supabase": "export default {functions:{invoke:(...args)=>globalThis.__aiCheckoutClient.functions.invoke(...args)}}",
        "\0ai-checkout-cart-item": "export default function CartItemCard(){return null}",
      };
      return modules[id] || null;
    },
  };
  const server = await createServer({ configFile: false, root: process.cwd(), plugins: [plugin, reactPlugin()], server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  const { default: CartDrawer } = await server.ssrLoadModule("/src/components/cart/CartDrawer.jsx");
  const { default: BottomNav } = await server.ssrLoadModule("/src/components/menu/CustomerMenuBottomNav.jsx");
  const { CustomerCheckoutProvider } = await server.ssrLoadModule("/src/context/CustomerCheckoutContext.jsx");
  function Track() { const location = useLocation(); return h("output", { "data-testid": "tracking" }, JSON.stringify({ path: location.pathname, search: location.search, state: location.state })); }
  function InvoicePage({ compact }) {
    const navigate = useNavigate();
    return h(React.Fragment, null,
      h(CartDrawer, { compact, close: () => {} }),
      h(BottomNav, { activePage: compact ? "chat" : "cart", tableNumber: "7" }),
      h("button", { onClick: () => navigate("/cart/cafe/7?branch=main"), "data-testid": "forced-navigation" }, "test-only forced navigation"));
  }
  const app = () => h(MemoryRouter, { initialEntries: ["/chat/cafe/7?branch=main"] }, h(CustomerCheckoutProvider, null, h(Routes, null,
    h(Route, { path: "/chat/:slug/:table", element: h(InvoicePage, { compact: true }) }),
    h(Route, { path: "/cart/:slug/:table", element: h(InvoicePage, { compact: false }) }),
    h(Route, { path: "/track/:slug/:orderId", element: h(Track) }))));
  test("compact invoice includes lines, addons, total and cash method; waits for explicit click and tracks confirmed order", async () => {
    setup(); render(app());
    await screen.findByText("Payment: cash at the store");
    assert.ok(screen.getByText("2 × برجر سبايسي"));
    assert.ok(screen.getByText("جبن"));
    assert.ok(screen.getAllByText("50.00 SAR").length >= 1);
    assert.equal(model.orders.length, 0);
    fireEvent.click(screen.getByRole("button", { name: "Place order" }));
    const tracking = JSON.parse((await screen.findByTestId("tracking")).textContent);
    assert.equal(model.orders.length, 1);
    assert.equal(model.orders[0].table_number, "7");
    assert.equal(model.orders[0].total_price, 50);
    assert.equal(model.cleared, true);
    assert.equal(tracking.path, "/track/cafe/order-1");
    assert.equal(tracking.search, "?branch=main");
    assert.equal(tracking.state.tableNumber, "7");
    assert.equal(tracking.state.trackingToken, "a".repeat(64));
    cleanup();
  });
  test("two rapid confirmation clicks share one submission", async () => {
    setup(); let release; model.deferred = new Promise((resolve) => { release = resolve; });
    render(app()); await screen.findByText("Payment: cash at the store");
    const button = screen.getByRole("button", { name: "Place order" });
    act(() => { fireEvent.click(button); fireEvent.click(button); });
    assert.equal(model.orders.length, 1);
    await act(async () => release());
    await screen.findByTestId("tracking");
    cleanup();
  });
  test("pending order survives route remount and cannot be submitted twice from cart", async () => {
    setup(); let release; model.deferred = new Promise((resolve) => { release = resolve; });
    render(app()); await screen.findByText("Payment: cash at the store");
    fireEvent.click(screen.getByRole("button", { name: "Place order" }));
    assert.equal(model.orders.length, 1);
    const nav = screen.getByRole("navigation");
    assert.ok([...nav.querySelectorAll("button")].every((button) => button.disabled));
    fireEvent.click(screen.getByTestId("forced-navigation"));
    const pendingButton = await screen.findByRole("button", { name: "Sending order…" });
    assert.equal(pendingButton.disabled, true);
    fireEvent.click(pendingButton);
    assert.equal(model.orders.length, 1);
    await act(async () => release());
    await screen.findByTestId("tracking");
    cleanup();
  });
  test("online-required store continues to Tap when name and email are left blank", async () => {
    setup(); model.config = { available: true, required: true };
    render(app());
    await screen.findByRole("button", { name: "Continue to Tap" });
    assert.equal(screen.queryByLabelText("Cash at the store"), null);
    fireEvent.click(screen.getByRole("button", { name: "Continue to Tap" }));
    await waitFor(() => assert.ok(model.invocations.some((entry) => entry.body.action === "create-checkout")));
    const checkout = model.invocations.find((entry) => entry.body.action === "create-checkout");
    assert.ok(checkout);
    assert.equal(Object.hasOwn(checkout.body, "customer_name"), false);
    assert.equal(Object.hasOwn(checkout.body, "customer_email"), false);
    assert.equal(model.orders.length, 0);
    assert.equal(model.cleared, false);
    await waitFor(() => assert.equal(screen.queryByRole("alert"), null));
    cleanup();
  });
  test("failed payment config fails closed in chat invoice, leaving cart untouched", async () => {
    setup(); model.configError = true;
    render(app());
    await screen.findByRole("alert");
    await waitFor(() => assert.equal(screen.getByRole("button", { name: "Place order" }).disabled, true));
    assert.equal(model.orders.length, 0);
    assert.equal(model.cleared, false);
    cleanup();
  });
  test.after(async () => { cleanup(); await server.close(); dom.window.close(); for (const key of ["__aiCheckoutCart", "__aiCheckoutOrders", "__aiCheckoutClient"]) delete globalThis[key]; });
}
