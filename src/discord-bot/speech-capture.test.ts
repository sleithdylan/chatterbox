import { EventEmitter } from "node:events";
import type { VoiceReceiver } from "@discordjs/voice";
import { describe, expect, it, vi } from "vitest";
import type { SpeechCaptureDeps } from "./speech-capture";
import { stereoToMonoPcm16, wireSpeechCapture } from "./speech-capture";

/** Fakes the subset of @discordjs/voice's VoiceReceiver this module touches: speaking events + per-user subscribe(). */
function fakeReceiver() {
  const speaking = new EventEmitter();
  const opusStream = Object.assign(new EventEmitter(), { pipe: vi.fn() });
  const subscribe = vi.fn(() => opusStream);

  return { speaking, subscribe, opusStream, asVoiceReceiver: { speaking, subscribe } as unknown as VoiceReceiver };
}

function createDeps(receiver: VoiceReceiver): { deps: SpeechCaptureDeps; stt: { openStream: ReturnType<typeof vi.fn> } } {
  const sttStream = { sendAudio: vi.fn(), close: vi.fn() };
  const stt = { openStream: vi.fn(() => sttStream) };

  return {
    stt,
    deps: {
      receiver,
      stt,
      resolveSpeaker: (userId: string) => userId,
      isBot: () => false,
      hasConsented: () => true,
      onTranscript: vi.fn(),
      onError: vi.fn(),
    },
  };
}

describe("wireSpeechCapture", () => {
  it("subscribes and opens an STT stream when a user starts speaking", () => {
    const receiver = fakeReceiver();
    const { deps, stt } = createDeps(receiver.asVoiceReceiver);

    wireSpeechCapture(deps);
    receiver.speaking.emit("start", "111");

    expect(receiver.subscribe).toHaveBeenCalledWith("111", expect.anything());
    expect(stt.openStream).toHaveBeenCalled();
  });

  it("does not re-subscribe a user who is already being captured", () => {
    const receiver = fakeReceiver();
    const { deps } = createDeps(receiver.asVoiceReceiver);

    wireSpeechCapture(deps);
    receiver.speaking.emit("start", "111");
    receiver.speaking.emit("start", "111");

    expect(receiver.subscribe).toHaveBeenCalledTimes(1);
  });

  it("ignores a user flagged as a bot", () => {
    const receiver = fakeReceiver();
    const { deps, stt } = createDeps(receiver.asVoiceReceiver);
    deps.isBot = (userId: string) => userId === "111";

    wireSpeechCapture(deps);
    receiver.speaking.emit("start", "111");

    expect(receiver.subscribe).not.toHaveBeenCalled();
    expect(stt.openStream).not.toHaveBeenCalled();
  });

  it("ignores a user who has not consented to voice capture", () => {
    const receiver = fakeReceiver();
    const { deps, stt } = createDeps(receiver.asVoiceReceiver);
    deps.hasConsented = (userId: string) => userId !== "111";

    wireSpeechCapture(deps);
    receiver.speaking.emit("start", "111");

    expect(receiver.subscribe).not.toHaveBeenCalled();
    expect(stt.openStream).not.toHaveBeenCalled();
  });
});

describe("stereoToMonoPcm16", () => {
  it("downmixes a 4-byte-aligned stereo buffer to the expected mono samples", () => {
    // Two stereo frames: (L=100, R=200) and (L=-10, R=10).
    const stereo = Buffer.alloc(8);
    stereo.writeInt16LE(100, 0);
    stereo.writeInt16LE(200, 2);
    stereo.writeInt16LE(-10, 4);
    stereo.writeInt16LE(10, 6);

    const mono = stereoToMonoPcm16(stereo);

    expect(mono.length).toBe(4);
    expect(mono.readInt16LE(0)).toBe((100 + 200) >> 1);
    expect(mono.readInt16LE(2)).toBe((-10 + 10) >> 1);
  });

  it("drops a trailing partial frame instead of reading/writing past the buffer", () => {
    // One full stereo frame (4 bytes) plus a 3-byte trailing remainder that isn't a complete frame.
    const stereo = Buffer.alloc(7);
    stereo.writeInt16LE(40, 0);
    stereo.writeInt16LE(60, 2);
    stereo.writeInt16LE(999, 4); // part of the dropped trailing remainder

    expect(() => stereoToMonoPcm16(stereo)).not.toThrow();
    const mono = stereoToMonoPcm16(stereo);

    expect(mono.length).toBe(2);
    expect(mono.readInt16LE(0)).toBe((40 + 60) >> 1);
  });
});
