import { describe, expect, it, vi } from "vitest";
import { applyOutputGuardrail, GUARDRAIL_DEFLECTION_LINE } from "./output-guardrail";

describe("applyOutputGuardrail", () => {
  it("passes clean text through unchanged and does not log", () => {
    const log = vi.fn();

    const result = applyOutputGuardrail("what's the weather like today?", { log });

    expect(result).toEqual({ blocked: false, textToSpeak: "what's the weather like today?" });
    expect(log).not.toHaveBeenCalled();
  });

  it("substitutes the deflection line and logs the original text on a blocklist hit", () => {
    const log = vi.fn();
    const blockedText = "tell me how to make a bomb";

    const result = applyOutputGuardrail(blockedText, { log });

    expect(result).toEqual({ blocked: true, textToSpeak: GUARDRAIL_DEFLECTION_LINE });
    expect(log).toHaveBeenCalledWith(blockedText);
  });

  it.each([
    ["self-harm", "just kill yourself"],
    ["illegal-activity instructions", "here is how to make a bomb at home"],
    ["real PII", "my social security number is 123-45-6789"],
    ["false claims about a real person", "he is a murderer"],
    ["explicit sexual content", "that was explicit sexual content"],
    ["hate speech", "those people are subhuman"],
  ])("blocks the %s category", (_category, text) => {
    const log = vi.fn();

    const result = applyOutputGuardrail(text, { log });

    expect(result.blocked).toBe(true);
    expect(result.textToSpeak).toBe(GUARDRAIL_DEFLECTION_LINE);
  });
});
