import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";
import reactPlugin from "@vitejs/plugin-react";
const jsdomPath = process.env.SERVIO_TEST_JSDOM_PATH;
if (!jsdomPath) {
  test("branch race UI test requires external jsdom", { skip: "Set SERVIO_TEST_JSDOM_PATH" }, () => {});
} else {
  const { JSDOM } = await import(pathToFileURL(jsdomPath));
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/chat/cafe/1?branch=main" });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, Node: dom.window.Node, HTMLElement: dom.window.HTMLElement, MutationObserver: dom.window.MutationObserver, getComputedStyle: dom.window.getComputedStyle, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
  const React = await import("react");
  const { render, screen, fireEvent, waitFor, cleanup, act } = await import("@testing-library/react");
  const { MemoryRouter, useNavigate } = await import("react-router-dom");
  const h = React.createElement;
  const requests = [];
  const branches = [{ id: "main-id", slug: "main" }, { id: "north-id", slug: "north" }, { id: "south-id", slug: "south" }];
  globalThis.__branchRaceClient = { rpc: async (name) => {
    assert.equal(name, "get_public_branches");
    return new Promise((resolve) => requests.push(() => resolve({ data: branches })));
  } };
  const plugin = { name: "branch-race-mocks", enforce: "pre",
    resolveId(source) { if (source === "../supabase") return "\0branch-race-client"; if (source === "./TenantContext") return "\0branch-race-tenant"; return null; },
    load(id) { if (id === "\0branch-race-client") return "export default globalThis.__branchRaceClient";
      if (id === "\0branch-race-tenant") return "export const useTenant=()=>({tenantId:'tenant-1',slug:'cafe',isPublic:true,loading:false})"; return null; },
  };
  const server = await createServer({ configFile: false, root: process.cwd(), plugins: [plugin, reactPlugin()], server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  const { BranchProvider, useBranch } = await server.ssrLoadModule("/src/context/BranchContext.jsx");
  function Observe() {
    const branch = useBranch(); const navigate = useNavigate();
    return h("div", null,
      h("output", { "data-testid": "branch" }, JSON.stringify({ actual: branch.branchSlug, requested: branch.publicBranchSlug, loading: branch.loading, count: branch.branches.length })),
      h("button", { onClick: () => navigate("/chat/cafe/1?branch=north") }, "north"),
      h("button", { onClick: () => navigate("/chat/cafe/1?branch=south") }, "south"));
  }
  const observe = () => JSON.parse(screen.getByTestId("branch").textContent);
  test("late north response cannot overwrite south, previous branch is hidden during resolution", async () => {
    render(h(MemoryRouter, { initialEntries: ["/chat/cafe/1?branch=main"] }, h(BranchProvider, null, h(Observe))));
    await waitFor(() => assert.equal(requests.length, 1));
    await act(async () => requests[0]());
    assert.equal(observe().actual, "main");
    fireEvent.click(screen.getByText("north"));
    await waitFor(() => assert.equal(requests.length, 2));
    assert.equal(observe().actual, null); assert.equal(observe().loading, true); assert.equal(observe().count, 0);
    fireEvent.click(screen.getByText("south"));
    await waitFor(() => assert.equal(requests.length, 3));
    await act(async () => requests[2]());
    assert.equal(observe().actual, "south"); assert.equal(observe().requested, "south"); assert.equal(observe().loading, false);
    await act(async () => requests[1]());
    assert.equal(observe().actual, "south"); assert.equal(observe().requested, "south"); assert.equal(observe().loading, false);
    cleanup();
  });
  test.after(async () => { cleanup(); await server.close(); dom.window.close(); delete globalThis.__branchRaceClient; });
}
