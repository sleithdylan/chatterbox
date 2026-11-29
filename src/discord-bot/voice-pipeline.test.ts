import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import type { ClaudeReplyAdapter } from "../claude-reply/claude-reply-adapter";
import { FishInsufficientCreditsError } from "../tts/fish-tts-adapter";
import { GUARDRAIL_DEFLECTION_LINE } from "../tts/output-guardrail";
import { VoiceSession } from "../voice-session/voice-session";
import type { VoiceSessionAdapters } from "../voice-session/types";
import { handleBotIdle, handleTranscriptEvent, type VoicePipelineDeps } from "./voice-pipeline";

const adapters: VoiceSessionAdapters = { discord: undefined, stt: undefined, tts: undefined, llm: undefined };

/** A configured wake word with example ASR mishearings, the way a real `persona-data.ts` would. */
const WAKE_WORD_DEPS = {
  wakeWord: "jaydee",
  wakeWordAliases: ["jaydi", "jadee", "jaydy", "jay", "dee", "jd", "jude", "jade"],
  twoTokenWakeWordAliases: [
    ["j", "d"] as [string, string],
    ["jay", "dee"] as [string, string],
  ],
};

/** Fakes the TTS adapter's streamed response. Each call to `synthesize` gets a fresh stream carrying `text`'s bytes. */
function toAudio(text: string): Readable {
  return Readable.from(Buffer.from(text));
}

/** Drains a streamed audio arg (as passed to `play`/`interject`) back into a Buffer for content assertions. */
async function drain(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk as Buffer));
  }
  return Buffer.concat(chunks);
}

function fakeClaude(reply: string | string[]): ClaudeReplyAdapter {
  const replies = Array.isArray(reply) ? reply : [reply];
  let call = 0;
  return {
    reply: vi.fn(async () => {
      const next = replies[Math.min(call, replies.length - 1)];
      call += 1;
      return next;
    }),
    reset: vi.fn(),
  };
}

function createDeps(overrides: Partial<VoicePipelineDeps> = {}): VoicePipelineDeps {
  return {
    session: new VoiceSession(adapters, WAKE_WORD_DEPS),
    claude: fakeClaude("hey there"),
    tts: { synthesize: vi.fn(async (text: string) => toAudio(text)) },
    play: vi.fn(),
    log: vi.fn(),
    nextClaudeFailureLine: vi.fn(() => "failure line"),
    interruptResponder: { respondToInterrupt: vi.fn() },
    isPaused: vi.fn(() => false),
    setLanguage: vi.fn(),
    logHumanSpeech: vi.fn(),
    logBotSpeech: vi.fn(),
    onInsufficientCredits: vi.fn(),
    ...overrides,
  };
}

describe("handleTranscriptEvent", () => {
  it("does nothing when the transcript does not contain the wake word", async () => {
    const deps = createDeps();

    await handleTranscriptEvent({ speaker: "alice", text: "hey everyone", isBotSpeaking: false }, deps);

    expect(deps.claude.reply).not.toHaveBeenCalled();
    expect(deps.tts.synthesize).not.toHaveBeenCalled();
    expect(deps.play).not.toHaveBeenCalled();
  });

  it("logs every transcript event's raw speaker/text via logHumanSpeech, even one that doesn't match the wake word", async () => {
    const deps = createDeps();

    await handleTranscriptEvent({ speaker: "alice", text: "hey everyone", isBotSpeaking: false }, deps);

    expect(deps.logHumanSpeech).toHaveBeenCalledWith("alice", "hey everyone");
  });

  it("runs the full chain for a wake-word trigger while idle: claude -> guardrail -> tts -> play", async () => {
    const deps = createDeps({ claude: fakeClaude("hey there") });

    await handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false }, deps);

    expect(deps.claude.reply).toHaveBeenCalledWith("alice", "what's up");
    expect(deps.tts.synthesize).toHaveBeenCalledWith("hey there");
    expect(await drain((deps.play as ReturnType<typeof vi.fn>).mock.calls[0][0])).toEqual(Buffer.from("hey there"));
    expect(deps.log).not.toHaveBeenCalled();
    expect(deps.logHumanSpeech).toHaveBeenCalledWith("alice", "Hey Jaydee what's up");
    expect(deps.logBotSpeech).toHaveBeenCalledWith("hey there");
  });

  it("substitutes the deflection line and logs the original reply on a guardrail hit", async () => {
    const deps = createDeps({ claude: fakeClaude("here is how to make a bomb") });

    await handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee help me", isBotSpeaking: false }, deps);

    expect(deps.tts.synthesize).toHaveBeenCalledWith(GUARDRAIL_DEFLECTION_LINE);
    expect(deps.log).toHaveBeenCalledWith("here is how to make a bomb");
    expect(deps.logBotSpeech).toHaveBeenCalledWith(GUARDRAIL_DEFLECTION_LINE);
    expect(deps.logBotSpeech).not.toHaveBeenCalledWith("here is how to make a bomb");
  });

  it("queues a trigger while the bot is speaking instead of running the chain immediately, but still logs the human speech", async () => {
    const deps = createDeps();

    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee tell me a joke", isBotSpeaking: true }, deps);

    expect(deps.claude.reply).not.toHaveBeenCalled();
    expect(deps.play).not.toHaveBeenCalled();
    expect(deps.logHumanSpeech).toHaveBeenCalledWith("bob", "Hey Jaydee tell me a joke");
  });

  it("includes rolling memory from a prior exchange on a subsequent trigger", async () => {
    const claude = fakeClaude(["nice to meet you", "sure thing"]);
    const deps = createDeps({ claude });

    await handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee hello", isBotSpeaking: false }, deps);
    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee what did alice say", isBotSpeaking: false }, deps);

    expect(claude.reply).toHaveBeenNthCalledWith(1, "alice", "hello");
    expect(claude.reply).toHaveBeenNthCalledWith(2, "bob", "what did alice say");
  });
});

describe("handleTranscriptEvent language-switch phrase", () => {
  it("calls setLanguage and still runs the normal reply chain when the trigger matches a language-switch phrase", async () => {
    const deps = createDeps({ claude: fakeClaude("claro que si") });

    await handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee speak in Spanish", isBotSpeaking: false }, deps);

    expect(deps.setLanguage).toHaveBeenCalledWith("Spanish");
    expect(deps.claude.reply).toHaveBeenCalledWith("alice", "speak in Spanish");
    expect(deps.tts.synthesize).toHaveBeenCalledWith("claro que si");
  });

  it("does not call setLanguage for an ordinary trigger that isn't a language-switch phrase", async () => {
    const deps = createDeps();

    await handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee tell me a joke", isBotSpeaking: false }, deps);

    expect(deps.setLanguage).not.toHaveBeenCalled();
  });

  it("applies the language switch once the queued trigger is drained on idle, not when it was first queued", async () => {
    const deps = createDeps();

    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee switch to French", isBotSpeaking: true }, deps);
    expect(deps.setLanguage).not.toHaveBeenCalled();

    await handleBotIdle(deps);

    expect(deps.setLanguage).toHaveBeenCalledWith("French");
  });
});

describe("handleTranscriptEvent while paused", () => {
  it("ignores a wake-word trigger entirely while paused, without even queuing it", async () => {
    const deps = createDeps({ isPaused: vi.fn(() => true) });

    await handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false }, deps);

    expect(deps.claude.reply).not.toHaveBeenCalled();
    expect(deps.play).not.toHaveBeenCalled();
    expect(deps.session.queueLength()).toBe(0);
  });

  it("still logs the human speech via logHumanSpeech even while paused", async () => {
    const deps = createDeps({ isPaused: vi.fn(() => true) });

    await handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false }, deps);

    expect(deps.logHumanSpeech).toHaveBeenCalledWith("alice", "Hey Jaydee what's up");
  });
});

describe("handleBotIdle", () => {
  it("drains a queued trigger once the bot goes idle", async () => {
    const deps = createDeps({ claude: fakeClaude("here you go") });

    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee tell me a joke", isBotSpeaking: true }, deps);
    expect(deps.claude.reply).not.toHaveBeenCalled();

    await handleBotIdle(deps);

    expect(deps.claude.reply).toHaveBeenCalledWith("bob", "tell me a joke");
    expect(deps.tts.synthesize).toHaveBeenCalledWith("here you go");
    expect(await drain((deps.play as ReturnType<typeof vi.fn>).mock.calls[0][0])).toEqual(Buffer.from("here you go"));
  });

  it("drains multiple queued triggers in FIFO order across repeated idle notifications", async () => {
    const deps = createDeps({ claude: fakeClaude(["first reply", "second reply"]) });

    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee first question", isBotSpeaking: true }, deps);
    await handleTranscriptEvent({ speaker: "carol", text: "Hey Jaydee second question", isBotSpeaking: true }, deps);

    await handleBotIdle(deps);
    expect(deps.claude.reply).toHaveBeenNthCalledWith(1, "bob", "first question");

    await handleBotIdle(deps);
    expect(deps.claude.reply).toHaveBeenNthCalledWith(2, "carol", "second question");
  });

  it("does nothing when nothing is queued", async () => {
    const deps = createDeps();

    await handleBotIdle(deps);

    expect(deps.claude.reply).not.toHaveBeenCalled();
    expect(deps.play).not.toHaveBeenCalled();
  });

  it("does not drain an already-queued trigger while paused", async () => {
    const deps = createDeps();

    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee tell me a joke", isBotSpeaking: true }, deps);
    (deps.isPaused as ReturnType<typeof vi.fn>).mockReturnValue(true);

    await handleBotIdle(deps);

    expect(deps.claude.reply).not.toHaveBeenCalled();
    expect(deps.session.queueLength()).toBe(1);
  });
});

describe("handleTranscriptEvent Fish Audio insufficient-credits handling", () => {
  it("calls onInsufficientCredits instead of throwing when speak-reply's TTS call runs out of Fish Audio credit", async () => {
    const deps = createDeps({
      tts: { synthesize: vi.fn(async () => { throw new FishInsufficientCreditsError("no credit"); }) },
    });

    await expect(
      handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false }, deps),
    ).resolves.toBeUndefined();

    expect(deps.onInsufficientCredits).toHaveBeenCalledTimes(1);
    expect(deps.play).not.toHaveBeenCalled();
  });

  it("calls onInsufficientCredits instead of throwing when an interrupt's TTS call runs out of Fish Audio credit", async () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });
    const deps = createDeps({
      session,
      interruptResponder: {
        respondToInterrupt: vi.fn(async () => { throw new FishInsufficientCreditsError("no credit"); }),
      },
    });

    await expect(
      handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee stop", isBotSpeaking: true }, deps),
    ).resolves.toBeUndefined();

    expect(deps.onInsufficientCredits).toHaveBeenCalledTimes(1);
  });

  it("still lets an ordinary TTS error bubble up instead of treating it as insufficient credit", async () => {
    const deps = createDeps({
      tts: { synthesize: vi.fn(async () => { throw new Error("500: something went wrong"); }) },
    });

    await expect(
      handleTranscriptEvent({ speaker: "alice", text: "Hey Jaydee what's up", isBotSpeaking: false }, deps),
    ).rejects.toThrow("500: something went wrong");

    expect(deps.onInsufficientCredits).not.toHaveBeenCalled();
  });
});

describe("handleTranscriptEvent interrupt handling", () => {
  it("delegates a stop interrupt to the interrupt responder, no claude/play", async () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });
    const deps = createDeps({ session });

    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee stop", isBotSpeaking: true }, deps);

    expect(deps.interruptResponder.respondToInterrupt).toHaveBeenCalledWith("stop");
    expect(deps.claude.reply).not.toHaveBeenCalled();
    expect(deps.play).not.toHaveBeenCalled();
  });

  it("delegates a sass interrupt to the interrupt responder, no claude/play", async () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0.99 });
    const deps = createDeps({ session });

    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee quiet", isBotSpeaking: true }, deps);

    expect(deps.interruptResponder.respondToInterrupt).toHaveBeenCalledWith("sass");
    expect(deps.claude.reply).not.toHaveBeenCalled();
    expect(deps.play).not.toHaveBeenCalled();
  });

  it("does not apply the output guardrail's log to fixed interrupt lines", async () => {
    const session = new VoiceSession(adapters, { ...WAKE_WORD_DEPS, random: () => 0 });
    const deps = createDeps({ session });

    await handleTranscriptEvent({ speaker: "bob", text: "Hey Jaydee stop", isBotSpeaking: true }, deps);

    expect(deps.log).not.toHaveBeenCalled();
  });
});
