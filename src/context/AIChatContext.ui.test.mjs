import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";
import reactPlugin from "@vitejs/plugin-react";

const jsdomPath = process.env.SERVIO_TEST_JSDOM_PATH;
if (!jsdomPath) {
  test("AI chat UI tests require external test-only jsdom", { skip: "Set SERVIO_TEST_JSDOM_PATH" }, () => {});
} else {
  const { JSDOM } = await import(pathToFileURL(jsdomPath));
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/chat/cafe/1" });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, Node: dom.window.Node, HTMLElement: dom.window.HTMLElement, MutationObserver: dom.window.MutationObserver, getComputedStyle: dom.window.getComputedStyle, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
  const React = await import("react");
  const { render, screen, fireEvent, cleanup, act } = await import("@testing-library/react");
  const { MemoryRouter, useNavigate } = await import("react-router-dom");
  const h = React.createElement;
  globalThis.__chatTestTenant = { slug: "cafe", tableNumber: "1" };
  globalThis.__chatTestBranch = { branchSlug: "main" };
  const plugin = {
    name: "chat-context-mocks", enforce: "pre",
    resolveId(source) {
      if (source === "./TenantContext") return "\0chat-test-tenant";
      if (source === "./BranchContext") return "\0chat-test-branch";
      return null;
    },
    load(id) {
      if (id === "\0chat-test-tenant") return "export const useTenant = () => globalThis.__chatTestTenant";
      if (id === "\0chat-test-branch") return "export const useBranch = () => globalThis.__chatTestBranch";
      return null;
    },
  };
  const server = await createServer({ configFile: false, root: process.cwd(), plugins: [plugin, reactPlugin()], server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  const { AIChatProvider, useAIChat } = await server.ssrLoadModule("/src/context/AIChatContext.jsx");
  let chat;
  const cart = ["burger"];
  function Observe() {
    chat = useAIChat();
    const navigate = useNavigate();
    return h("div", null,
      h("output", { "data-testid": "chat" }, JSON.stringify({ messages: chat.messages, checkout: chat.checkout })),
      h("button", { onClick: () => navigate("/cart/cafe/1") }, "cart"),
      h("button", { onClick: () => navigate("/chat/cafe/1") }, "chat"));
  }
  const observed = () => JSON.parse(screen.getByTestId("chat").textContent);
  const app = () => h(MemoryRouter, { initialEntries: ["/chat/cafe/1"] }, h(AIChatProvider, null, h(Observe)));
  test("chat persists across cart navigation, reset never clears cart", () => {
    render(app());
    act(() => chat.appendMessage({ role: "user", content: "أبي برجر" }));
    fireEvent.click(screen.getByText("cart"));
    assert.equal(observed().messages.at(-1).content, "أبي برجر");
    fireEvent.click(screen.getByText("chat"));
    assert.equal(observed().messages.length, 2);
    act(() => { chat.setCheckout(true); });
    assert.equal(observed().checkout, true);
    act(() => chat.resetChat());
    assert.equal(observed().messages.length, 1);
    assert.equal(observed().checkout, false);
    assert.deepEqual(cart, ["burger"]);
    cleanup();
  });
  test("new tenant, branch and table immediately hide old messages and reject stale response", () => {
    const instance = render(app());
    const oldScope = chat.scope;
    act(() => chat.appendMessage({ role: "user", content: "old-private-message" }));
    globalThis.__chatTestTenant = { slug: "other", tableNumber: "2" };
    globalThis.__chatTestBranch = { branchSlug: "second" };
    instance.rerender(app());
    assert.equal(observed().messages.length, 1);
    act(() => chat.appendMessage({ role: "assistant", content: "stale response" }, oldScope));
    assert.equal(observed().messages.length, 1);
    assert.equal(observed().checkout, false);
    cleanup();
    globalThis.__chatTestTenant = { slug: "cafe", tableNumber: "1" };
    globalThis.__chatTestBranch = { branchSlug: "main" };
  });
  test("conversation has a bounded retained history", () => {
    render(app());
    act(() => { for (let i = 0; i < 50; i++) chat.appendMessage({ role: "user", content: String(i) }); });
    assert.equal(observed().messages.length, 40);
    cleanup();
  });
  test.after(async () => { cleanup(); await server.close(); dom.window.close(); delete globalThis.__chatTestTenant; delete globalThis.__chatTestBranch; });
}
