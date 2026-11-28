import { describe, expect, it } from "vitest";
import { sanitizeExpressionTags } from "./expression-tag-sanitizer";

describe("sanitizeExpressionTags", () => {
  it("leaves well-formed tags within the per-sentence cap untouched", () => {
    expect(sanitizeExpressionTags("[happy] That's great news.")).toBe("[happy] That's great news.");
    expect(sanitizeExpressionTags("[sad][whispering] I miss you.")).toBe("[sad][whispering] I miss you.");
  });

  it("drops tags beyond the third one in a sentence", () => {
    const input = "[happy][excited][nervous][curious] What a day!";
    expect(sanitizeExpressionTags(input)).toBe("[happy][excited][nervous] What a day!");
  });

  it("drops a tag whose contents are too long to read as a cue", () => {
    const longTag = `[${"a".repeat(41)}]`;
    expect(sanitizeExpressionTags(`${longTag} Hello there.`)).toBe("Hello there.");
  });

  it("strips stray unmatched brackets", () => {
    expect(sanitizeExpressionTags("[happy that's great.")).toBe("happy that's great.");
    expect(sanitizeExpressionTags("that's great] news.")).toBe("that's great news.");
  });

  it("caps tags per sentence independently across multiple sentences", () => {
    const input = "[happy][excited][nervous][curious] First one. [sad][angry][scared][worried] Second one.";
    expect(sanitizeExpressionTags(input)).toBe("[happy][excited][nervous] First one. [sad][angry][scared] Second one.");
  });

  it("leaves plain text with no tags unchanged", () => {
    expect(sanitizeExpressionTags("Just a normal sentence.")).toBe("Just a normal sentence.");
  });
});
