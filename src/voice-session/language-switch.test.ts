import { describe, expect, it } from "vitest";
import { matchLanguageSwitchPhrase } from "./language-switch";

describe("matchLanguageSwitchPhrase", () => {
  it.each([
    ["speak in Spanish", "Spanish"],
    ["talk in French", "French"],
    ["switch to German", "German"],
  ])("matches %j", (content, expected) => {
    expect(matchLanguageSwitchPhrase(content)).toBe(expected);
  });

  it("matches case-insensitively, returning the canonical casing", () => {
    expect(matchLanguageSwitchPhrase("SPEAK IN spanish")).toBe("Spanish");
  });

  it("matches a multi-word language name", () => {
    expect(matchLanguageSwitchPhrase("speak in Mandarin Chinese")).toBe("Mandarin Chinese");
  });

  it("tolerates trailing punctuation", () => {
    expect(matchLanguageSwitchPhrase("speak in Spanish.")).toBe("Spanish");
  });

  it("returns null for a language not in the fixed /language list", () => {
    expect(matchLanguageSwitchPhrase("speak in Klingon")).toBeNull();
  });

  it("matches 'switch to auto' to go back to auto-detecting the speaker's language", () => {
    expect(matchLanguageSwitchPhrase("switch to auto")).toBe("Auto");
  });

  it("matches 'speak in auto' case-insensitively", () => {
    expect(matchLanguageSwitchPhrase("speak in AUTO")).toBe("Auto");
  });

  it("returns null for ordinary speech that isn't a language-switch phrase", () => {
    expect(matchLanguageSwitchPhrase("tell me a joke")).toBeNull();
  });

  it("returns null for an empty or whitespace-only phrase", () => {
    expect(matchLanguageSwitchPhrase("")).toBeNull();
  });
});
