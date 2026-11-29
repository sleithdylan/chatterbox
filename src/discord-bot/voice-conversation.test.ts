import type { VoiceReceiver } from "@discordjs/voice";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../env";
import type { TtsAdapter } from "../tts/fish-tts-adapter";
import type { GuildVoiceController } from "./guild-voice-controller";
import type { SpeechCaptureDeps } from "./speech-capture";

const handleTranscriptEvent = vi.fn<(event: { speaker: string; text: string; isBotSpeaking: boolean }) => Promise<void>>(
  async () => {},
);
const handleBotIdle = vi.fn<() => Promise<void>>(async () => {});

vi.mock("./voice-pipeline", () => ({
  handleTranscriptEvent,
  handleBotIdle,
}));

let capturedSpeechCaptureDeps: SpeechCaptureDeps | undefined;
const detachSpeechCapture = vi.fn();

vi.mock("./speech-capture", () => ({
  wireSpeechCapture: (deps: SpeechCaptureDeps) => {
    capturedSpeechCaptureDeps = deps;
    return detachSpeechCapture;
  },
}));

// Imported after the mocks above so `createVoiceConversation` picks up the mocked modules.
const { createVoiceConversation } = await import("./voice-conversation");

const env = {
  REPLY_LANGUAGE: "Auto",
  ATTENTION_WINDOW_SECONDS: 30,
  WAKE_ON_GREETING: true,
} as Env;

function fakeVoiceController(): GuildVoiceController {
  return {
    speak: vi.fn(),
    onIdle: vi.fn(),
    isSpeaking: vi.fn(() => false),
  } as unknown as GuildVoiceController;
}

function emitTranscript(speaker: string, text: string): void {
  capturedSpeechCaptureDeps?.onTranscript(speaker, text);
}

let conversation: ReturnType<typeof createVoiceConversation>;

describe("createVoiceConversation transcript debounce/merge", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    handleTranscriptEvent.mockClear();
    handleBotIdle.mockClear();
    detachSpeechCapture.mockClear();
    capturedSpeechCaptureDeps = undefined;

    conversation = createVoiceConversation(
      env,
      fakeVoiceController(),
      { synthesize: vi.fn() } as unknown as TtsAdapter,
      () => true,
      vi.fn(),
    );
    conversation.attachReceiver({} as VoiceReceiver, (userId) => userId, () => false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("merges two same-speaker transcripts arriving within the debounce window into one dispatch", () => {
    emitTranscript("alice", "hello");
    vi.advanceTimersByTime(300);
    emitTranscript("alice", "world");
    vi.advanceTimersByTime(700);

    expect(handleTranscriptEvent).toHaveBeenCalledTimes(1);
    const [event] = handleTranscriptEvent.mock.calls[0];
    expect(event.speaker).toBe("alice");
    expect(event.text).toBe("hello world");
  });

  it("dispatches two same-speaker transcripts separately when they arrive further apart than the debounce window", () => {
    emitTranscript("alice", "hello");
    vi.advanceTimersByTime(700);
    emitTranscript("alice", "world");
    vi.advanceTimersByTime(700);

    expect(handleTranscriptEvent).toHaveBeenCalledTimes(2);
    expect(handleTranscriptEvent.mock.calls[0][0].text).toBe("hello");
    expect(handleTranscriptEvent.mock.calls[1][0].text).toBe("world");
  });

  it("never merges transcripts from two different speakers, even within the debounce window", () => {
    emitTranscript("alice", "hello");
    vi.advanceTimersByTime(300);
    emitTranscript("bob", "hi there");
    vi.advanceTimersByTime(700);

    expect(handleTranscriptEvent).toHaveBeenCalledTimes(2);
    const speakers = handleTranscriptEvent.mock.calls.map((call) => call[0].speaker);
    expect(speakers.sort()).toEqual(["alice", "bob"]);
  });

  it("suppresses a pending merged dispatch when detach() is called before the debounce timer fires", () => {
    emitTranscript("alice", "hello");
    vi.advanceTimersByTime(300);

    // Leaving the channel (or re-attaching a receiver) both route through detach().
    conversation.detach();

    vi.advanceTimersByTime(700);

    expect(handleTranscriptEvent).not.toHaveBeenCalled();
  });
});
