import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMenuItemSavePayload,
  createMenuItemImageSelection,
  resolveMenuItemImageForSave,
} from "./menuItemImageValue.js";

const EXISTING_IMAGE = "https://cdn.example.com/existing.webp";
const NEW_IMAGE = "https://cdn.example.com/replacement.webp";
const NEW_BASE64 = "data:image/webp;base64,bmV3";
const fields = { id: "item-id", name: "Renamed item", price: 19.5 };

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function selectImage(overrides = {}) {
  return createMenuItemImageSelection({ name: "new.webp" }, {
    prepareImage: async () => NEW_BASE64,
    uploadImage: async () => NEW_IMAGE,
    ...overrides,
  });
}

test("preserves the existing image in the legacy value resolver", () => {
  assert.equal(resolveMenuItemImageForSave("", EXISTING_IMAGE), EXISTING_IMAGE);
  assert.equal(resolveMenuItemImageForSave(NEW_IMAGE, EXISTING_IMAGE), NEW_IMAGE);
  assert.equal(resolveMenuItemImageForSave("", ""), "/logo-icon.webp");
});

test("metadata update without file selection explicitly sets imageChanged false and omits image", async () => {
  const payload = await buildMenuItemSavePayload({
    itemToEdit: { id: "item-id", branch_id: "branch-id", image: EXISTING_IMAGE },
    fields: { ...fields, image: EXISTING_IMAGE },
  });
  assert.equal(payload.imageChanged, false);
  assert.equal(Object.hasOwn(payload, "image"), false);
  assert.equal(payload.name, fields.name);
  assert.equal(payload.price, fields.price);
  assert.equal(payload.branch_id, "branch-id");
});

test("old Base64 is never sent or re-uploaded when no new file was selected", async () => {
  const oldBase64 = "data:image/png;base64,b2xk";
  // No selection means no preparation/storage call is created at all.
  const payload = await buildMenuItemSavePayload({
    itemToEdit: { ...fields, image: oldBase64 },
    fields: { ...fields, image: oldBase64 },
  });
  assert.equal(payload.imageChanged, false);
  assert.equal(Object.hasOwn(payload, "image"), false);
  assert.equal(JSON.stringify(payload).includes("base64"), false);
});

test("unchanged missing, NULL and empty DB images remain omitted, not replaced with a logo", async () => {
  for (const image of [undefined, null, ""]) {
    const payload = await buildMenuItemSavePayload({ itemToEdit: { ...fields, image }, fields });
    assert.equal(payload.imageChanged, false);
    assert.equal(Object.hasOwn(payload, "image"), false);
    // The server applies an image assignment only when the key exists.
    const preservedImage = Object.hasOwn(payload, "image") ? payload.image : image;
    assert.equal(preservedImage, image);
  }
});

test("stale imageChanged flags cannot leak from the item or form into metadata updates", async () => {
  const payload = await buildMenuItemSavePayload({
    itemToEdit: { ...fields, image: EXISTING_IMAGE, imageChanged: true },
    fields: { ...fields, imageChanged: true, image: "/logo-icon.webp" },
  });
  assert.equal(payload.imageChanged, false);
  assert.equal(Object.hasOwn(payload, "image"), false);
});

test("saving before the current DB image loads never sends its placeholder or late Base64", async () => {
  const imageFetch = deferred();
  const item = { ...fields, image: null, imageLoading: true };
  const saving = buildMenuItemSavePayload({ itemToEdit: item, fields: { ...fields, image: "" } });
  imageFetch.promise.then((image) => { item.image = image; item.imageLoading = false; });
  const payload = await saving;
  imageFetch.resolve("data:image/png;base64,b2xk");
  await imageFetch.promise;
  assert.equal(payload.imageChanged, false);
  assert.equal(Object.hasOwn(payload, "image"), false);
});

test("an explicitly selected replacement uploads once and successful retries reuse its URL", async () => {
  const uploads = [];
  const selection = selectImage({ uploadImage: async (image) => { uploads.push(image); return NEW_IMAGE; } });
  await selection.promise;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const payload = await buildMenuItemSavePayload({ itemToEdit: { ...fields, image: EXISTING_IMAGE }, fields, selection });
    assert.equal(payload.imageChanged, true);
    assert.equal(payload.image, NEW_IMAGE);
  }
  assert.deepEqual(uploads, [NEW_BASE64]);
});

test("Save during selected-file compression waits for that file, not the old form image", async () => {
  const preparation = deferred();
  let uploadCount = 0;
  let settled = false;
  const selection = selectImage({
    prepareImage: () => preparation.promise,
    uploadImage: async (image) => { uploadCount += 1; assert.equal(image, NEW_BASE64); return NEW_IMAGE; },
  });
  const saving = buildMenuItemSavePayload({
    itemToEdit: { ...fields, image: EXISTING_IMAGE }, fields: { ...fields, image: EXISTING_IMAGE }, selection,
  }).then((payload) => { settled = true; return payload; });
  await Promise.resolve();
  assert.equal(settled, false);
  assert.equal(uploadCount, 0);
  preparation.resolve(NEW_BASE64);
  const payload = await saving;
  assert.equal(payload.imageChanged, true);
  assert.equal(payload.image, NEW_IMAGE);
  assert.equal(uploadCount, 1);
});

test("Save during an in-flight background upload waits without starting another upload", async () => {
  const upload = deferred();
  const started = deferred();
  let uploadCount = 0;
  const selection = selectImage({ uploadImage: () => { uploadCount += 1; started.resolve(); return upload.promise; } });
  await started.promise;
  const saving = buildMenuItemSavePayload({ itemToEdit: fields, fields, selection });
  assert.equal(uploadCount, 1);
  upload.resolve(NEW_IMAGE);
  const payload = await saving;
  assert.equal(payload.imageChanged, true);
  assert.equal(payload.image, NEW_IMAGE);
  assert.equal(uploadCount, 1);
});

test("failed uploads retain replacement intent and retry on Save instead of preserving the old image silently", async () => {
  const failure = new Error("Storage unavailable");
  let uploadCount = 0;
  let preparationCount = 0;
  const selection = selectImage({
    prepareImage: async () => { preparationCount += 1; return NEW_BASE64; },
    uploadImage: async () => { uploadCount += 1; if (uploadCount <= 2) throw failure; return NEW_IMAGE; },
  });
  assert.equal((await selection.promise).error, failure);
  await assert.rejects(buildMenuItemSavePayload({ itemToEdit: fields, fields, selection }), failure);
  assert.equal(selection.source, NEW_BASE64);
  assert.equal(selection.result.error, failure);
  const payload = await buildMenuItemSavePayload({ itemToEdit: fields, fields, selection });
  assert.equal(payload.imageChanged, true);
  assert.equal(payload.image, NEW_IMAGE);
  assert.equal(preparationCount, 1);
  assert.equal(uploadCount, 3);
});

test("compression failures also keep selection intent and cannot save the old image", async () => {
  const failure = new Error("Could not prepare file");
  let uploadCount = 0;
  const selection = selectImage({
    prepareImage: async () => { throw failure; },
    uploadImage: async () => { uploadCount += 1; return NEW_IMAGE; },
  });
  await selection.promise;
  await assert.rejects(buildMenuItemSavePayload({ itemToEdit: fields, fields, selection }), failure);
  assert.equal(uploadCount, 0);
  assert.equal(selection.result.error, failure);
});

test("a superseded or closed selection cannot upload after delayed compression", async () => {
  const preparation = deferred();
  const started = deferred();
  let current;
  const uploads = [];
  const first = selectImage({
    prepareImage: () => { started.resolve(); return preparation.promise; },
    uploadImage: async (image) => { uploads.push(image); return EXISTING_IMAGE; },
    isCurrent: () => current === first,
  });
  current = first;
  await started.promise;
  const second = selectImage({
    uploadImage: async (image) => { uploads.push(image); return NEW_IMAGE; },
    isCurrent: () => current === second,
  });
  current = second;
  preparation.resolve("data:image/webp;base64,c3RhbGU=");
  assert.deepEqual(await first.promise, { cancelled: true });
  const payload = await buildMenuItemSavePayload({ itemToEdit: fields, fields, selection: second });
  assert.equal(payload.image, NEW_IMAGE);
  assert.deepEqual(uploads, [NEW_BASE64]);
});

test("a late old-image fetch cannot replace an explicitly selected new file in the save", async () => {
  const item = { ...fields, image: null, imageLoading: true };
  const selection = selectImage();
  item.image = "data:image/png;base64,b2xk";
  item.imageLoading = false;
  const payload = await buildMenuItemSavePayload({ itemToEdit: item, fields: { ...fields, image: item.image }, selection });
  assert.equal(payload.imageChanged, true);
  assert.equal(payload.image, NEW_IMAGE);
});

test("adds always include an image, with a default only when there is no selected file", async () => {
  for (const image of [undefined, null, ""]) {
    const payload = await buildMenuItemSavePayload({ fields: { ...fields, image, imageChanged: true } });
    assert.equal(payload.image, "/logo-icon.webp");
    assert.equal(Object.hasOwn(payload, "imageChanged"), false);
  }
  const payload = await buildMenuItemSavePayload({ fields, selection: selectImage() });
  assert.equal(payload.image, NEW_IMAGE);
  assert.equal(Object.hasOwn(payload, "imageChanged"), false);
});
