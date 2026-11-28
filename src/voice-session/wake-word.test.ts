import { describe, expect, it } from "vitest";
import { matchWakeWord, type MatchWakeWordOptions } from "./wake-word";

/**
 * A configured wake word, tuned with example ASR mishearings the way a real
 * `persona-data.ts` would (see `botName`/`wakeWordAliases`/`twoTokenWakeWordAliases`)
 * — exercises the fuzzy-matching machinery without baking any one name into
 * `wake-word.ts` itself.
 */
const BASE_OPTIONS: MatchWakeWordOptions = {
  wakeWord: "jaydee",
  wakeWordAliases: ["jaydi", "jadee", "jaydy", "jay", "dee", "jd", "jude", "jade"],
  twoTokenWakeWordAliases: [
    ["j", "d"],
    ["jay", "dee"],
  ],
};

describe("matchWakeWord greetingWakeEnabled", () => {
  it("does not wake on a bare greeting when the option is left off", () => {
    expect(matchWakeWord("Hello, how's everyone doing?", BASE_OPTIONS)).toEqual({ triggered: false, content: "" });
  });

  it.each(["Hi", "Hey", "Hello", "Yo", "Sup", "Howdy", "Hola", "Ciao", "Bonjour", "Namaste"])(
    "wakes on the bare greeting '%s' when enabled",
    (greeting) => {
      expect(matchWakeWord(`${greeting}, tell me a joke`, { ...BASE_OPTIONS, greetingWakeEnabled: true })).toEqual({
        triggered: true,
        content: "tell me a joke",
      });
    },
  );

  it("wakes on \"what's up\" when enabled", () => {
    expect(matchWakeWord("What's up, tell me a joke", { ...BASE_OPTIONS, greetingWakeEnabled: true })).toEqual({
      triggered: true,
      content: "tell me a joke",
    });
  });

  it("still prefers the name-based match when both would apply", () => {
    expect(
      matchWakeWord("Hey Jaydee, what's the weather like?", { ...BASE_OPTIONS, greetingWakeEnabled: true }),
    ).toEqual({
      triggered: true,
      content: "what's the weather like?",
    });
  });

  it("tolerates a leading filler word before the greeting within the scan window", () => {
    expect(matchWakeWord("Uh, hello, what time is it", { ...BASE_OPTIONS, greetingWakeEnabled: true })).toEqual({
      triggered: true,
      content: "what time is it",
    });
  });

  it("does not wake on a greeting beyond the scan window", () => {
    expect(
      matchWakeWord("um um um um hello, what time is it", { ...BASE_OPTIONS, greetingWakeEnabled: true }),
    ).toEqual({
      triggered: false,
      content: "",
    });
  });

  it("does not wake on ordinary speech with no greeting or wake word", () => {
    expect(matchWakeWord("the weather is nice today", { ...BASE_OPTIONS, greetingWakeEnabled: true })).toEqual({
      triggered: false,
      content: "",
    });
  });
});

describe("matchWakeWord", () => {
  it("matches the bare exact wake word with no 'Hey' needed", () => {
    expect(matchWakeWord("Jaydee, what's the weather like?", BASE_OPTIONS)).toEqual({
      triggered: true,
      content: "what's the weather like?",
    });
  });

  it("does not bare-match a fuzzy alias without 'Hey' — only the exact spelling gets that fallback", () => {
    expect(matchWakeWord("Jaydi, what's the weather like?", BASE_OPTIONS)).toEqual({
      triggered: false,
      content: "",
    });
  });

  it("matches exact 'Hey <wake word>'", () => {
    expect(matchWakeWord("Hey Jaydee, what's the weather like?", BASE_OPTIONS)).toEqual({
      triggered: true,
      content: "what's the weather like?",
    });
  });

  it("matches 'Hello <wake word>' using the second lead word", () => {
    expect(matchWakeWord("Hello Jaydee, what's the weather like?", BASE_OPTIONS)).toEqual({
      triggered: true,
      content: "what's the weather like?",
    });
  });

  it.each(["jaydi", "jadee", "jaydy", "jay", "dee", "jd", "jude", "jade"])(
    "matches the configured fuzzy alias 'Hey %s'",
    (variant) => {
      expect(matchWakeWord(`Hey ${variant} tell me a joke`, BASE_OPTIONS)).toEqual({
        triggered: true,
        content: "tell me a joke",
      });
    },
  );

  it("matches 'Hey J.D.' where the tokenizer splits the initialism into two single-letter tokens", () => {
    expect(matchWakeWord("Hey, J.D., tell me about GTA 6.", BASE_OPTIONS)).toEqual({
      triggered: true,
      content: "tell me about GTA 6.",
    });
  });

  it("matches 'Hey, Jd,' (comma-separated, no period) the same as any other fuzzy alias", () => {
    expect(matchWakeWord("Hey, Jd, tell me about GTA 6.", BASE_OPTIONS)).toEqual({
      triggered: true,
      content: "tell me about GTA 6.",
    });
  });

  it("matches 'Hey J-D' where the tokenizer splits the dashed initialism into two single-letter tokens", () => {
    expect(matchWakeWord("Hey J-D, tell me about GTA 6.", BASE_OPTIONS)).toEqual({
      triggered: true,
      content: "tell me about GTA 6.",
    });
  });

  it("matches 'Hey Jay dee' heard as two separate words", () => {
    expect(matchWakeWord("Hey Jay dee, what's the weather like?", BASE_OPTIONS)).toEqual({
      triggered: true,
      content: "what's the weather like?",
    });
  });

  it("tolerates a leading filler word before 'Hey' within the scan window", () => {
    expect(matchWakeWord("Uh, hey Jaydee, what time is it", BASE_OPTIONS)).toEqual({
      triggered: true,
      content: "what time is it",
    });
  });

  it("does not match when a filler word is wedged between 'Hey' and the wake word", () => {
    expect(matchWakeWord("Hey, uh, Jaydee, what time is it", BASE_OPTIONS)).toEqual({
      triggered: false,
      content: "",
    });
  });

  it("does not match a bare 'Hey' with nothing after it", () => {
    expect(matchWakeWord("Hey", BASE_OPTIONS)).toEqual({ triggered: false, content: "" });
  });

  it("does not match when the phrase appears beyond the scan window", () => {
    expect(matchWakeWord("um um um um Hey Jaydee, what time is it", BASE_OPTIONS)).toEqual({
      triggered: false,
      content: "",
    });
  });

  it("does not match ordinary speech with no wake word", () => {
    expect(matchWakeWord("hey everyone, how's it going?", BASE_OPTIONS)).toEqual({ triggered: false, content: "" });
  });

  it("matches a differently configured wake word with no aliases at all", () => {
    expect(matchWakeWord("Hey Echo, what's the weather like?", { wakeWord: "echo" })).toEqual({
      triggered: true,
      content: "what's the weather like?",
    });
  });

  it("does not widen to fuzzy matching when no aliases are configured", () => {
    expect(matchWakeWord("Hey Eco, what's the weather like?", { wakeWord: "echo" })).toEqual({
      triggered: false,
      content: "",
    });
  });
});
