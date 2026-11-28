import { EventEmitter } from "node:events";
import type { VoiceReceiver } from "@discordjs/voice";
import { describe, expect, it, vi } from "vitest";
import type { SpeechCaptureDeps } from "./speech-capture";
import { wireSpeechCapture } from "./speech-capture";

/** Fakes the subset of @discordjs/voice's VoiceReceiver this module touches: speaking events + per-user subscribe(). */
function fakeReceiver() {
  const speaking = new EventEmitter();
  const opusStream = Object.assign(new EventEmitter(), { pipe: vi.fn() });
  const subscribe = vi.fn(() => opusStream);

  return { speaking, subscribe, opusStream, asVoiceReceiver: { speaking, subscribe } as unknown as VoiceReceiver };
}

function createDeps(
  receiver: VoiceReceiver,
  hasConsented: (userId: string) => boolean,
): { deps: SpeechCaptureDeps; stt: { openStream: ReturnType<typeof vi.fn> } } {
  const sttStream = { sendAudio: vi.fn(), close: vi.fn() };
  const stt = { openStream: vi.fn(() => sttStream) };

  return {
    stt,
    deps: {
      receiver,
      stt,
      resolveSpeaker: (userId: string) => userId,
      onTranscript: vi.fn(),
      onError: vi.fn(),
      hasConsented,
    },
  };
}

describe("wireSpeechCapture consent gating", () => {
  it("does not subscribe or open an STT stream when hasConsented returns false", () => {
    const receiver = fakeReceiver();
    const { deps, stt } = createDeps(receiver.asVoiceReceiver, () => false);

    wireSpeechCapture(deps);
    receiver.speaking.emit("start", "111");

    expect(receiver.subscribe).not.toHaveBeenCalled();
    expect(stt.openStream).not.toHaveBeenCalled();
  });

  it("never fires onTranscript for a non-consenting speaker", () => {
    const receiver = fakeReceiver();
    const { deps } = createDeps(receiver.asVoiceReceiver, () => false);

    wireSpeechCapture(deps);
    receiver.speaking.emit("start", "111");

    expect(deps.onTranscript).not.toHaveBeenCalled();
  });

  it("subscribes and opens an STT stream as before when hasConsented returns true", () => {
    const receiver = fakeReceiver();
    const { deps, stt } = createDeps(receiver.asVoiceReceiver, () => true);

    wireSpeechCapture(deps);
    receiver.speaking.emit("start", "111");

    expect(receiver.subscribe).toHaveBeenCalledWith("111", expect.anything());
    expect(stt.openStream).toHaveBeenCalled();
  });

  it("checks consent per speaking user ID", () => {
    const receiver = fakeReceiver();
    const hasConsented = vi.fn((userId: string) => userId === "allowed");
    const { deps } = createDeps(receiver.asVoiceReceiver, hasConsented);

    wireSpeechCapture(deps);
    receiver.speaking.emit("start", "blocked");

    expect(hasConsented).toHaveBeenCalledWith("blocked");
    expect(receiver.subscribe).not.toHaveBeenCalled();
  });
});
