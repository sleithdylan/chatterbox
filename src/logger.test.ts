import { describe, expect, it } from "vitest";
import { resolveLogLevel } from "./logger";

describe("resolveLogLevel", () => {
  it("defaults to debug in development when no explicit level is set", () => {
    expect(resolveLogLevel("development", undefined)).toBe("debug");
  });

  it("defaults to info outside development when no explicit level is set", () => {
    expect(resolveLogLevel("production", undefined)).toBe("info");
    expect(resolveLogLevel("test", undefined)).toBe("info");
  });

  it("uses the explicit level regardless of NODE_ENV", () => {
    expect(resolveLogLevel("development", "warn")).toBe("warn");
    expect(resolveLogLevel("production", "error")).toBe("error");
  });
});
