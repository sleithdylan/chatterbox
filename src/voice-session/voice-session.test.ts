import { describe, expect, it } from "vitest";
import { VoiceSession, type VoiceSessionDeps } from "./voice-session";
import type { VoiceSessionAdapters } from "./types";

const adapters: VoiceSessionAdapters = {
  discord: undefined,
  stt: undefined,
  tts: undefined,
  llm: undefined,
};

/**
 * A configured wake word, tuned with example ASR mishearings the way a real
 * `persona-data.ts` would (see `botName`/`wakeWordAliases`/`twoTokenWakeWordAliases`).
 */
const WAKE_WORD_DEPS: VoiceSessionDeps = {
  wakeWord: "jaydee",
  wakeWordAliases: ["jaydi", "jadee", "jaydy", "jay", "dee", "jd", "jude", "jade"],
  twoTokenWakeWordAliases: [
    ["j", "d"],
    ["jay", "dee"],
  ],
};

describe("VoiceSession wake-word matching", () => {
  it("matches the exact spelling case-insensitively and emits speak-reply while idle", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    const intent = session.handleTranscript({
      speaker: "alice",
      text: "JAYDEE, what's the weather like?",
      isBotSpeaking: false,
    });

    expect(intent).toEqual({
      type: "speak-reply",
      speaker: "alice",
      content: "what's the weather like?",
    });
  });

  it.each(["Jaydi", "Jadee", "Jaydy"])("matches the near-misspelling %s", (variant) => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    const intent = session.handleTranscript({
      speaker: "bob",
      text: `Hey ${variant} tell me a joke`,
      isBotSpeaking: false,
    });

    expect(intent).toEqual({
      type: "speak-reply",
      speaker: "bob",
      content: "tell me a joke",
    });
  });

  it("ignores ordinary speech that does not resemble the wake word", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    const intent = session.handleTranscript({
      speaker: "carol",
      text: "hey everyone, how's it going?",
      isBotSpeaking: false,
    });

    expect(intent).toEqual({ type: "ignore" });
  });

  it("ignores a near-miss word that isn't on the known-misspelling list", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    const intent = session.handleTranscript({
      speaker: "carol",
      text: "Hey Jaydoe, what's up?",
      isBotSpeaking: false,
    });

    expect(intent).toEqual({ type: "ignore" });
  });
});

describe("VoiceSession trigger happy path", () => {
  it("emits speak-reply immediately when the bot is idle", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    const intent = session.handleTranscript({
      speaker: "alice",
      text: "Hey Jaydee what time is it",
      isBotSpeaking: false,
    });

    expect(intent).toEqual({
      type: "speak-reply",
      speaker: "alice",
      content: "what time is it",
    });
  });

  it("ignores a bare greeting with no wake word by default", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    const intent = session.handleTranscript({
      speaker: "alice",
      text: "Hello, how's it going?",
      isBotSpeaking: false,
    });

    expect(intent).toEqual({ type: "ignore" });
  });

  it("wakes on a bare greeting when greetingWakeEnabled is set", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, greetingWakeEnabled: true });

    const intent = session.handleTranscript({
      speaker: "alice",
      text: "Hello, how's it going?",
      isBotSpeaking: false,
    });

    expect(intent).toEqual({
      type: "speak-reply",
      speaker: "alice",
      content: "how's it going?",
    });
  });

  it("queues a wake-word trigger instead of dropping or interrupting while the bot is speaking", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    const intent = session.handleTranscript({
      speaker: "bob",
      text: "Hey Jaydee what's your favorite color",
      isBotSpeaking: true,
    });

    expect(intent).toEqual({ type: "ignore" });
  });

  it("processes a queued trigger once the bot goes idle", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    session.handleTranscript({
      speaker: "bob",
      text: "Hey Jaydee what's your favorite color",
      isBotSpeaking: true,
    });

    const intent = session.notifyIdle();

    expect(intent).toEqual({
      type: "speak-reply",
      speaker: "bob",
      content: "what's your favorite color",
    });
  });

  it("processes multiple queued triggers in FIFO order", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    session.handleTranscript({ speaker: "bob", text: "Hey Jaydee first question", isBotSpeaking: true });
    session.handleTranscript({ speaker: "carol", text: "Hey Jaydee second question", isBotSpeaking: true });

    expect(session.notifyIdle()).toEqual({
      type: "speak-reply",
      speaker: "bob",
      content: "first question",
    });
    expect(session.notifyIdle()).toEqual({
      type: "speak-reply",
      speaker: "carol",
      content: "second question",
    });
  });

  it("emits ignore when there is nothing queued and the bot goes idle", () => {
    const session = new VoiceSession(adapters, WAKE_WORD_DEPS);

    expect(session.notifyIdle()).toEqual({ type: "ignore" });
  });
});

describe("VoiceSession interrupt handling", () => {
  it("rolls stop when the random source is below 0.5 on a wake-word-prefixed 'stop' while speaking", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    const intent = session.handleTranscript({ speaker: "bob", text: "Hey Jaydee stop", isBotSpeaking: true });

    expect(intent).toEqual({ type: "interrupt-stop" });
  });

  it("rolls sass when the random source is 0.5 or above on a wake-word-prefixed 'quiet' while speaking", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0.5 });

    const intent = session.handleTranscript({ speaker: "bob", text: "Hey Jaydee quiet", isBotSpeaking: true });

    expect(intent).toEqual({ type: "interrupt-sass" });
  });

  it.each(["stahp", "kwiet"])("fuzzy-matches %s as an interrupt word", (variant) => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    const intent = session.handleTranscript({ speaker: "bob", text: `Hey Jaydee ${variant}`, isBotSpeaking: true });

    expect(intent).toEqual({ type: "interrupt-stop" });
  });

  it("never interrupts on a bare 'stop' with no wake word", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    const intent = session.handleTranscript({ speaker: "bob", text: "stop", isBotSpeaking: true });

    expect(intent).toEqual({ type: "ignore" });
  });

  it("treats the wake word alone while speaking as a normal queued trigger, not an interrupt", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    const intent = session.handleTranscript({ speaker: "bob", text: "Hey Jaydee", isBotSpeaking: true });

    expect(intent).toEqual({ type: "ignore" });
    expect(session.notifyIdle()).toEqual({ type: "speak-reply", speaker: "bob", content: "" });
  });

  it("does not interrupt when 'stop' follows the wake word but the bot is idle — it's a normal trigger", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    const intent = session.handleTranscript({ speaker: "bob", text: "Hey Jaydee stop", isBotSpeaking: false });

    expect(intent).toEqual({ type: "speak-reply", speaker: "bob", content: "stop" });
  });

  it("leaves other already-queued triggers unaffected by an interrupt", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    session.handleTranscript({ speaker: "carol", text: "Hey Jaydee earlier question", isBotSpeaking: true });
    const interruptIntent = session.handleTranscript({ speaker: "bob", text: "Hey Jaydee stop", isBotSpeaking: true });

    expect(interruptIntent).toEqual({ type: "interrupt-stop" });
    expect(session.notifyIdle()).toEqual({ type: "speak-reply", speaker: "carol", content: "earlier question" });
  });
});

describe("VoiceSession attention window", () => {
  it("responds to speech with no wake word while within the attention window after a trigger", () => {
    let now = 0;
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, now: () => now, attentionWindowMs: 1000 });

    session.handleTranscript({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false });
    now += 500;
    const intent = session.handleTranscript({ speaker: "alice", text: "tell me a joke", isBotSpeaking: false });

    expect(intent).toEqual({ type: "speak-reply", speaker: "alice", content: "tell me a joke" });
  });

  it("ignores speech with no wake word once the attention window has lapsed", () => {
    let now = 0;
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, now: () => now, attentionWindowMs: 1000 });

    session.handleTranscript({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false });
    now += 1000;
    const intent = session.handleTranscript({ speaker: "alice", text: "tell me a joke", isBotSpeaking: false });

    expect(intent).toEqual({ type: "ignore" });
  });

  it("refreshes the attention window on each accepted implicit trigger", () => {
    let now = 0;
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, now: () => now, attentionWindowMs: 1000 });

    session.handleTranscript({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false });
    now += 900;
    session.handleTranscript({ speaker: "alice", text: "one more thing", isBotSpeaking: false });
    now += 900;
    const intent = session.handleTranscript({ speaker: "alice", text: "and another", isBotSpeaking: false });

    expect(intent).toEqual({ type: "speak-reply", speaker: "alice", content: "and another" });
  });

  it("ignores ordinary speech before any wake-word trigger has happened, regardless of the attention window", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, attentionWindowMs: 1000 });

    const intent = session.handleTranscript({ speaker: "alice", text: "just chatting", isBotSpeaking: false });

    expect(intent).toEqual({ type: "ignore" });
  });

  it("queues implicit speech (no wake word) within the attention window while the bot is speaking", () => {
    let now = 0;
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, now: () => now, attentionWindowMs: 1000 });

    session.handleTranscript({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: true });
    now += 500;
    const intent = session.handleTranscript({ speaker: "alice", text: "another question", isBotSpeaking: true });

    expect(intent).toEqual({ type: "ignore" });
    expect(session.notifyIdle()).toEqual({ type: "speak-reply", speaker: "alice", content: "what's up" });
    expect(session.notifyIdle()).toEqual({ type: "speak-reply", speaker: "alice", content: "another question" });
  });

  it("interrupts on a bare stop/quiet within the attention window while the bot is speaking, no wake word needed", () => {
    let now = 0;
    const session = new VoiceSession(adapters, {
      ...WAKE_WORD_DEPS,
      now: () => now,
      attentionWindowMs: 1000,
      random: () => 0,
    });

    session.handleTranscript({ speaker: "alice", text: "Hey Jaydee tell me a story", isBotSpeaking: true });
    now += 500;
    const intent = session.handleTranscript({ speaker: "alice", text: "stop", isBotSpeaking: true });

    expect(intent).toEqual({ type: "interrupt-stop" });
  });

  it("responds to a different speaker's wake-word-less speech within the attention window — anyone can be heard once the bot is awake", () => {
    let now = 0;
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, now: () => now, attentionWindowMs: 1000 });

    session.handleTranscript({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false });
    now += 500;
    const intent = session.handleTranscript({ speaker: "bob", text: "background chatter", isBotSpeaking: false });

    expect(intent).toEqual({ type: "speak-reply", speaker: "bob", content: "background chatter" });
  });

  it("lets any speaker refresh the attention window, not just whoever triggered it", () => {
    let now = 0;
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, now: () => now, attentionWindowMs: 1000 });

    session.handleTranscript({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false });
    now += 900;
    session.handleTranscript({ speaker: "bob", text: "my turn", isBotSpeaking: false });
    now += 900;
    const aliceIntent = session.handleTranscript({ speaker: "alice", text: "still there?", isBotSpeaking: false });

    expect(aliceIntent).toEqual({ type: "speak-reply", speaker: "alice", content: "still there?" });
  });
});

describe("VoiceSession 'stop <wake word>' in either order", () => {
  it("interrupts on 'stop <wake word>' even with no prior trigger at all", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    const intent = session.handleTranscript({ speaker: "bob", text: "stop jaydee", isBotSpeaking: true });

    expect(intent).toEqual({ type: "interrupt-stop" });
  });

  it("interrupts on '<wake word> stop' with no 'hey' needed", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0.5 });

    const intent = session.handleTranscript({ speaker: "bob", text: "jaydee stop", isBotSpeaking: true });

    expect(intent).toEqual({ type: "interrupt-sass" });
  });

  it("interrupts on 'stop <wake-word alias>' from any speaker, not just the one who triggered the window", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    session.handleTranscript({ speaker: "alice", text: "Hey Jaydee tell me a long story", isBotSpeaking: false });
    const intent = session.handleTranscript({ speaker: "carol", text: "stop jay", isBotSpeaking: true });

    expect(intent).toEqual({ type: "interrupt-stop" });
  });

  it("does not treat an unrelated 'stop' with no wake word nearby as an interrupt phrase before any trigger", () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });

    const intent = session.handleTranscript({ speaker: "bob", text: "stop doing that", isBotSpeaking: true });

    expect(intent).toEqual({ type: "ignore" });
  });
});
