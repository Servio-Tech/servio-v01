import { describe, expect, test } from "vitest";
import { getCartStorageKey } from "./cartStorage";

describe("cart storage scope", () => {
  test("uses different storage keys for different restaurants", () => {
    expect(getCartStorageKey("cafe-one", "main")).not.toBe(getCartStorageKey("cafe-two", "main"));
  });

  test("keeps each branch cart separate within a restaurant", () => {
    expect(getCartStorageKey("cafe-one", "north")).not.toBe(getCartStorageKey("cafe-one", "south"));
  });

  test("uses the public branch slug while branch data is still loading", () => {
    expect(getCartStorageKey("cafe-one", null, "north")).toBe(getCartStorageKey("cafe-one", "north"));
  });

  test("keeps each table cart separate within the same branch", () => {
    expect(getCartStorageKey("cafe-one", "main", null, "7")).not.toBe(getCartStorageKey("cafe-one", "main", null, "8"));
  });
});
