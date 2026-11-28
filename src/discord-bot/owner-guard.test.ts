import { describe, expect, it } from "vitest";
import { isOwner } from "./owner-guard";

describe("isOwner", () => {
  it("returns true when the invoking user ID matches the configured owner ID", () => {
    expect(isOwner("111", "111")).toBe(true);
  });

  it("returns false when the invoking user ID does not match the configured owner ID", () => {
    expect(isOwner("111", "222")).toBe(false);
  });
});
