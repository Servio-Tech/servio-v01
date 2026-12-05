import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";
import reactPlugin from "@vitejs/plugin-react";

const jsdomPath = process.env.SERVIO_TEST_JSDOM_PATH;
if (!jsdomPath) {
  test("menu image UI tests require external test-only jsdom", { skip: "Set SERVIO_TEST_JSDOM_PATH" }, () => {});
} else {
  const { JSDOM } = await import(pathToFileURL(jsdomPath));
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/menu/cafe/1" });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    Node: dom.window.Node,
    HTMLElement: dom.window.HTMLElement,
    MutationObserver: dom.window.MutationObserver,
    getComputedStyle: dom.window.getComputedStyle,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
  // No image URLs are fetched. Only the provider/cache behavior is under test.
  globalThis.Image = class {
    set src(value) { this._src = value; queueMicrotask(() => this.onload?.()); }
    get src() { return this._src; }
  };
  const React = await import("react");
  const { render, cleanup, act, waitFor } = await import("@testing-library/react");
  const h = React.createElement;
  const copy = (value) => structuredClone(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const ok = (data) => ({ data: copy(data), error: null });
  const pause = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
  const deferred = () => {
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    return { promise, resolve };
  };
  const baseItem = (id, extra = {}) => ({
    id, name: `Item ${id}`, price: 12, category_id: "category-1", description: "Menu item",
    available: true, tenant_id: "tenant-1", branch_id: "branch-1", created_at: "2026-01-01T00:00:00Z",
    allergens: [], recommendation_item_ids: [], addon_options: [], free_addon_item_ids: [], max_addons: 0,
    ...extra,
  });

  function makeDatabase(rows = [baseItem("item-1")]) {
    const database = {
      rows: copy(rows),
      categories: [{ id: "category-1", name: "Main", tenant_id: "tenant-1", branch_id: "branch-1" }],
      images: new Map(rows.map((row) => [`${row.branch_id}:${row.id}`, row.image ?? `${row.branch_id}/${row.id}.webp`])),
      rpcCalls: [], queryCalls: [], channels: [], imageRead: null,
      branchIds: { main: "branch-1", second: "branch-2" },
    };
    const details = (row) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== "image"));
    database.supabase = {
      async rpc(name, args) {
        const call = { name, args: copy(args) };
        database.rpcCalls.push(call);
        const branchId = database.branchIds[args?.p_branch_slug] || "branch-1";
        switch (name) {
          case "get_public_menu_item_details":
            return ok(database.rows.filter((row) => row.branch_id === branchId).map(details));
          case "get_public_categories": return ok(database.categories);
          case "get_public_menu_promotions": return ok([]);
          case "get_public_menu_item_images": {
            if (database.imageRead) return database.imageRead(call);
            return ok(args.p_item_ids.map((id) => ({ id, image: database.images.get(`${branchId}:${id}`) ?? null })));
          }
          case "save_menu_item_with_ingredients": {
            const item = args.p_item;
            const index = database.rows.findIndex((row) => row.id === item.id && row.branch_id === item.branch_id);
            assert.notEqual(index, -1, "mock save must identify a real row in the requested branch");
            database.rows[index] = { ...database.rows[index], ...copy(item) };
            if (own(item, "image")) database.images.set(`${item.branch_id}:${item.id}`, item.image);
            return ok(item.id);
          }
          default: throw new Error(`Unexpected RPC: ${name}`);
        }
      },
      from(table) {
        let columns = "*";
        const filters = [];
        let ids;
        let single = false;
        let promise;
        const execute = async () => {
          const call = { table, columns, filters: copy(filters), ids: copy(ids), single };
          database.queryCalls.push(call);
          let rows;
          if (table === "menu_items") rows = database.rows;
          else if (table === "categories") rows = database.categories;
          else if (["menu_ingredients", "menu_item_ingredients", "menu_addon_complements"].includes(table)) rows = [];
          else throw new Error(`Unexpected table: ${table}`);
          rows = rows.filter((row) => filters.every(([key, value]) => row[key] === value) && (!ids || ids.includes(row.id)));
          if (table === "menu_items" && columns === "id,image") {
            rows = rows.map((row) => ({ id: row.id, image: database.images.get(`${row.branch_id}:${row.id}`) ?? null }));
          } else if (columns !== "*") {
            const selected = columns.split(",");
            rows = rows.map((row) => Object.fromEntries(selected.filter((key) => own(row, key)).map((key) => [key, row[key]])));
          }
          return ok(single ? rows[0] ?? null : rows);
        };
        const query = {
          select(value) { columns = value; return query; },
          eq(key, value) { filters.push([key, value]); return query; },
          in(key, values) { assert.equal(key, "id"); ids = values; return query; },
          order() { return query; },
          maybeSingle() { single = true; return query; },
          then(resolve, reject) { promise ||= execute(); return promise.then(resolve, reject); },
        };
        return query;
      },
      channel(name) {
        database.channels.push(name);
        const channel = { on() { return channel; }, subscribe() { return channel; } };
        return channel;
      },
      async removeChannel() { return "ok"; },
    };
    return database;
  }

  const plugin = {
    name: "menu-image-context-mocks", enforce: "pre",
    resolveId(source) {
      if (source === "./TenantContext") return "\0menu-image-test-tenant";
      if (source === "./BranchContext") return "\0menu-image-test-branch";
      if (source === "../supabase") return "\0menu-image-test-supabase";
      return null;
    },
    load(id) {
      if (id === "\0menu-image-test-tenant") return "export const useTenant = () => globalThis.__menuImageTestTenant";
      if (id === "\0menu-image-test-branch") return "export const useBranch = () => globalThis.__menuImageTestBranch";
      if (id === "\0menu-image-test-supabase") return "export default { rpc: (...args) => globalThis.__menuImageTestDatabase.supabase.rpc(...args), from: (...args) => globalThis.__menuImageTestDatabase.supabase.from(...args), channel: (...args) => globalThis.__menuImageTestDatabase.supabase.channel(...args), removeChannel: (...args) => globalThis.__menuImageTestDatabase.supabase.removeChannel(...args) }";
      return null;
    },
  };
  const server = await createServer({ configFile: false, root: process.cwd(), plugins: [plugin, reactPlugin()], server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  const { MenuProvider, useMenu } = await server.ssrLoadModule("/src/context/MenuContext.jsx");
  let menu;
  let database;
  function Observe() {
    menu = useMenu();
    return h("output", { "data-testid": "menu" }, JSON.stringify({ items: menu.items, menuLoading: menu.menuLoading, menuError: menu.menuError }));
  }
  const app = () => h(MenuProvider, null, h(Observe));
  const imageCalls = () => database.rpcCalls.filter((call) => call.name === "get_public_menu_item_images");
  const detailCalls = () => database.rpcCalls.filter((call) => call.name === "get_public_menu_item_details");
  const saveCalls = () => database.rpcCalls.filter((call) => call.name === "save_menu_item_with_ingredients");
  const waitForMenu = async (count = 1) => waitFor(() => {
    assert.equal(menu.menuLoading, false);
    assert.equal(menu.menuError, null);
    assert.equal(menu.items.length, count);
  });
  const settle = async () => act(async () => { await pause(); });
  function reset({ isPublic = true, isTracking = false, rows } = {}) {
    database = makeDatabase(rows);
    globalThis.__menuImageTestDatabase = database;
    globalThis.__menuImageTestTenant = { slug: isPublic ? "cafe" : null, tenantId: "tenant-1", tableNumber: "1", isPublic, isTracking, loading: false };
    globalThis.__menuImageTestBranch = { selectedBranchId: "branch-1", branchSlug: "main", loading: false };
    menu = undefined;
  }
  test.beforeEach(() => reset());
  test.afterEach(() => cleanup());

  test("public image RPCs are batched and cached across same-scope rerenders and tracking round trips", async () => {
    const rows = Array.from({ length: 10 }, (_, index) => baseItem(`item-${index + 1}`));
    reset({ rows });
    database.images.set("branch-1:item-10", null);
    const instance = render(app());
    await waitForMenu(10);
    await waitFor(() => assert.ok(menu.items.every((item) => item.imageLoading === false)));
    assert.deepEqual(imageCalls().map((call) => call.args.p_item_ids.length), [8, 2]);
    assert.deepEqual(imageCalls().flatMap((call) => call.args.p_item_ids).sort(), rows.map((row) => row.id).sort());
    for (const { args } of imageCalls()) {
      assert.equal(args.p_slug, "cafe");
      assert.equal(args.p_branch_slug, "main");
    }
    assert.equal(menu.items.find((item) => item.id === "item-10").image, null);
    const firstImages = menu.items.map((item) => item.image);
    await act(async () => { await Promise.all(rows.flatMap((row) => [menu.loadItemImage(row.id), menu.loadItemImage(row.id)])); });
    globalThis.__menuImageTestTenant = { ...globalThis.__menuImageTestTenant, tableNumber: "2" };
    instance.rerender(app());
    await settle();
    assert.equal(detailCalls().length, 1, "same-scope rerender does not reread the menu");
    assert.equal(imageCalls().length, 2);

    globalThis.__menuImageTestTenant = { ...globalThis.__menuImageTestTenant, isTracking: true };
    instance.rerender(app());
    await settle();
    assert.deepEqual(menu.items.map((item) => item.image), firstImages, "tracking preserves a warm menu");
    await act(async () => { menu.preloadMenuImages(); await menu.refreshMenu(); });
    assert.equal(detailCalls().length, 1, "tracking never requests catalog data");
    assert.equal(imageCalls().length, 2);

    globalThis.__menuImageTestTenant = { ...globalThis.__menuImageTestTenant, isTracking: false };
    instance.rerender(app());
    await waitFor(() => assert.equal(detailCalls().length, 2));
    await waitForMenu(10);
    await settle();
    assert.deepEqual(menu.items.map((item) => item.image), firstImages);
    assert.equal(imageCalls().length, 2, "returning from tracking reuses both image and no-image cache entries");
  });

  test("a cold direct tracking visit performs no catalog or image reads", async () => {
    reset({ isTracking: true });
    render(app());
    await act(async () => { menu.preloadMenuImages(); await menu.refreshMenu(); });
    await settle();
    assert.equal(menu.menuLoading, false);
    assert.deepEqual(menu.items, []);
    assert.deepEqual(database.rpcCalls, []);
    assert.deepEqual(database.queryCalls, []);
    assert.deepEqual(database.channels, []);
  });

  for (const isPublic of [true, false]) {
    test(`${isPublic ? "public" : "private"} unresolved branch performs no requests, including manual image loading`, async () => {
      reset({ isPublic });
      globalThis.__menuImageTestBranch = { selectedBranchId: null, branchSlug: null, loading: true };
      const instance = render(app());
      await act(async () => { await menu.loadItemImage("item-1"); menu.preloadMenuImages(); await menu.refreshMenu(); });
      await settle();
      assert.equal(menu.menuLoading, true);
      assert.deepEqual(menu.items, []);
      assert.deepEqual(database.rpcCalls, []);
      assert.deepEqual(database.queryCalls, []);
      assert.deepEqual(database.channels, []);
      globalThis.__menuImageTestBranch = { selectedBranchId: "branch-1", branchSlug: "main", loading: false };
      instance.rerender(app());
      await waitForMenu();
      assert.ok(database.rpcCalls.length + database.queryCalls.length > 0, "reads resume only after branch resolution");
      await settle();
    });
  }

  test("a stale image response from the old branch cannot overwrite the new branch's same-ID item", async () => {
    reset({ rows: [baseItem("shared"), baseItem("shared", { branch_id: "branch-2", name: "Second branch item" })] });
    const oldRead = deferred();
    database.imageRead = (call) => call.args.p_branch_slug === "main"
      ? oldRead.promise
      : Promise.resolve(ok([{ id: "shared", image: "second/new.webp" }]));
    const instance = render(app());
    await waitFor(() => assert.equal(imageCalls().length, 1));
    assert.equal(menu.items[0].imageLoading, true);
    globalThis.__menuImageTestBranch = { selectedBranchId: "branch-2", branchSlug: "second", loading: false };
    instance.rerender(app());
    await waitFor(() => {
      assert.equal(menu.items[0]?.name, "Second branch item");
      assert.equal(menu.items[0]?.image, "second/new.webp");
    });
    await act(async () => { oldRead.resolve(ok([{ id: "shared", image: "main/stale.webp" }])); await oldRead.promise; });
    await settle();
    assert.equal(menu.items[0].branch_id, "branch-2");
    assert.equal(menu.items[0].image, "second/new.webp");
    assert.equal(menu.items[0].imageLoading, false);
    assert.deepEqual(imageCalls().map((call) => call.args.p_branch_slug), ["main", "second"]);
  });

  test("A-to-B-to-A navigation rejects the first A cache's stale response and retained load callback", async () => {
    reset({ rows: [baseItem("shared"), baseItem("shared", { branch_id: "branch-2", name: "Second branch item" })] });
    const firstARead = deferred();
    let aReads = 0;
    database.imageRead = (call) => {
      if (call.args.p_branch_slug === "main") {
        aReads += 1;
        if (aReads === 1) return firstARead.promise;
        return Promise.resolve(ok([{ id: "shared", image: "main/current.webp" }]));
      }
      return Promise.resolve(ok([{ id: "shared", image: "second/current.webp" }]));
    };
    const instance = render(app());
    await waitFor(() => assert.equal(imageCalls().length, 1));
    const retainedFirstALoad = menu.loadItemImage;
    globalThis.__menuImageTestBranch = { selectedBranchId: "branch-2", branchSlug: "second", loading: false };
    instance.rerender(app());
    await waitFor(() => assert.equal(menu.items[0]?.image, "second/current.webp"));
    globalThis.__menuImageTestBranch = { selectedBranchId: "branch-1", branchSlug: "main", loading: false };
    instance.rerender(app());
    await waitFor(() => assert.equal(menu.items[0]?.image, "main/current.webp"));
    await act(async () => {
      firstARead.resolve(ok([{ id: "shared", image: "main/obsolete-first-visit.webp" }]));
      await firstARead.promise;
      await retainedFirstALoad("uncached-stale-callback-id");
    });
    await settle();
    assert.equal(menu.items[0].branch_id, "branch-1");
    assert.equal(menu.items[0].image, "main/current.webp", "matching scope text alone must not admit an obsolete cache instance");
    assert.deepEqual(imageCalls().map((call) => call.args.p_branch_slug), ["main", "second", "main"], "a retained callback cannot issue a request through the obsolete first-A cache");
  });

  for (const loaded of [true, false]) {
    test(`private text-only update omits image from p_item when the image is ${loaded ? "loaded Base64" : "unloaded"}`, async () => {
      const oldImage = "data:image/png;base64,b2xkLWltYWdl";
      reset({ isPublic: false, rows: [baseItem("item-1", { image: oldImage })] });
      render(app());
      await waitForMenu();
      assert.equal(menu.items[0].image, null, "metadata must not carry the Base64 image");
      if (loaded) {
        await act(async () => { await menu.loadItemImage("item-1"); });
        assert.equal(menu.items[0].image, oldImage);
      }
      let result;
      await act(async () => {
        result = await menu.updateItem({ ...menu.items[0], name: "Renamed", available: true, category_id: "category-1", imageChanged: false });
      });
      assert.equal(result.error, null);
      assert.equal(saveCalls().length, 1);
      const payload = saveCalls()[0].args.p_item;
      assert.equal(own(payload, "image"), false, "unchanged image must be absent, not null or an old Base64 string");
      assert.equal(own(payload, "imageChanged"), false, "UI-only flags must not be persisted");
      assert.equal(payload.name, "Renamed");
      assert.equal(payload.category_id, "category-1");
      assert.equal(payload.branch_id, "branch-1");
      assert.equal(payload.tenant_id, "tenant-1");
      assert.equal(database.images.get("branch-1:item-1"), oldImage);
      const imageReads = database.queryCalls.filter((call) => call.table === "menu_items" && call.columns === "id,image");
      assert.equal(imageReads.length, loaded ? 1 : 0, "saving an unloaded image does not load it first");
      assert.ok(database.queryCalls.filter((call) => call.table === "menu_items" && call.columns !== "id,image").every((call) => !call.columns.split(",").includes("image")), "all metadata and save readbacks exclude image");
      await act(async () => { await menu.refreshMenu(); await menu.loadItemImage("item-1"); });
      assert.equal(menu.items[0].image, oldImage);
      assert.equal(menu.items[0].name, "Renamed");
    });
  }

  test("private explicit image replacement includes image and retains the new cached image after refresh", async () => {
    const oldImage = "data:image/png;base64,b2xk";
    const newImage = "data:image/png;base64,bmV3";
    reset({ isPublic: false, rows: [baseItem("item-1", { image: oldImage })] });
    render(app());
    await waitForMenu();
    await act(async () => { await menu.loadItemImage("item-1"); });
    assert.equal(menu.items[0].image, oldImage);
    let result;
    await act(async () => {
      result = await menu.updateItem({ ...menu.items[0], available: true, category_id: "category-1", image: newImage, imageChanged: true });
    });
    assert.equal(result.error, null);
    assert.equal(saveCalls()[0].args.p_item.image, newImage);
    assert.equal(menu.items[0].image, newImage);
    const imageReadCount = database.queryCalls.filter((call) => call.columns === "id,image").length;
    await act(async () => { await menu.refreshMenu(); });
    assert.equal(menu.items[0].image, newImage, "metadata refresh must not resurrect the old image cache entry");
    await act(async () => { await menu.loadItemImage("item-1"); });
    assert.equal(menu.items[0].image, newImage);
    assert.equal(database.queryCalls.filter((call) => call.columns === "id,image").length, imageReadCount, "the successful save primes the image cache without another image read");
  });

  test.after(async () => {
    cleanup();
    await server.close();
    dom.window.close();
    delete globalThis.__menuImageTestTenant;
    delete globalThis.__menuImageTestBranch;
    delete globalThis.__menuImageTestDatabase;
    delete globalThis.Image;
  });
}
