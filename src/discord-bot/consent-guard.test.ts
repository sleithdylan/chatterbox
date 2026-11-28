import { describe, expect, it } from "vitest";
import { forgetConsent, grantConsent, hasConsented, revokeConsent, type ConsentRecord } from "./consent-guard";

describe("hasConsented", () => {
  it("returns true when the user ID has a grant in the record", () => {
    expect(hasConsented("111", { "111": "2024-01-01T00:00:00.000Z" })).toBe(true);
  });

  it("returns false when the user ID has no grant in the record", () => {
    expect(hasConsented("111", { "222": "2024-01-01T00:00:00.000Z" })).toBe(false);
  });

  it("returns false for an empty record", () => {
    expect(hasConsented("111", {})).toBe(false);
  });
});

describe("grantConsent", () => {
  it("returns a new record with the user added at the given timestamp", () => {
    const original: ConsentRecord = {};

    const result = grantConsent(original, "111", "2024-01-01T00:00:00.000Z");

    expect(result).toEqual({ "111": "2024-01-01T00:00:00.000Z" });
  });

  it("leaves the original record untouched", () => {
    const original: ConsentRecord = { "222": "2024-01-01T00:00:00.000Z" };

    grantConsent(original, "111", "2024-06-01T00:00:00.000Z");

    expect(original).toEqual({ "222": "2024-01-01T00:00:00.000Z" });
  });

  it("overwrites an existing grant's timestamp for the same user", () => {
    const original: ConsentRecord = { "111": "2024-01-01T00:00:00.000Z" };

    const result = grantConsent(original, "111", "2024-06-01T00:00:00.000Z");

    expect(result).toEqual({ "111": "2024-06-01T00:00:00.000Z" });
  });
});

describe("revokeConsent", () => {
  it("returns a new record with the user removed", () => {
    const original: ConsentRecord = { "111": "2024-01-01T00:00:00.000Z", "222": "2024-02-01T00:00:00.000Z" };

    const result = revokeConsent(original, "111");

    expect(result).toEqual({ "222": "2024-02-01T00:00:00.000Z" });
  });

  it("leaves the original record untouched", () => {
    const original: ConsentRecord = { "111": "2024-01-01T00:00:00.000Z" };

    revokeConsent(original, "111");

    expect(original).toEqual({ "111": "2024-01-01T00:00:00.000Z" });
  });

  it("is a no-op (but still returns a copy) when the user had no grant", () => {
    const original: ConsentRecord = { "222": "2024-02-01T00:00:00.000Z" };

    const result = revokeConsent(original, "111");

    expect(result).toEqual({ "222": "2024-02-01T00:00:00.000Z" });
  });
});

describe("forgetConsent", () => {
  it("returns a new record with the user removed", () => {
    const original: ConsentRecord = { "111": "2024-01-01T00:00:00.000Z", "222": "2024-02-01T00:00:00.000Z" };

    const result = forgetConsent(original, "111");

    expect(result).toEqual({ "222": "2024-02-01T00:00:00.000Z" });
  });

  it("leaves the original record untouched", () => {
    const original: ConsentRecord = { "111": "2024-01-01T00:00:00.000Z" };

    forgetConsent(original, "111");

    expect(original).toEqual({ "111": "2024-01-01T00:00:00.000Z" });
  });

  it("is a no-op (but still returns a copy) when the user had no grant", () => {
    const original: ConsentRecord = { "222": "2024-02-01T00:00:00.000Z" };

    const result = forgetConsent(original, "111");

    expect(result).toEqual({ "222": "2024-02-01T00:00:00.000Z" });
  });
});
