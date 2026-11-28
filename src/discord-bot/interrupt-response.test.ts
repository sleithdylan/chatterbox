import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import type { TtsAdapter } from "../tts/fish-tts-adapter";
import { createInterruptResponder, type InterruptResponderDeps } from "./interrupt-response";
import type { GuildVoiceController } from "./guild-voice-controller";

function toAudio(text: string): Readable {
  return Readable.from(Buffer.from(text));
}

function createDeps(overrides: Partial<InterruptResponderDeps> = {}): InterruptResponderDeps {
  const voiceController = {
    pauseSpeaking: vi.fn(),
    resumeSpeaking: vi.fn(),
    stopSpeaking: vi.fn(),
    interject: vi.fn(async () => {}),
  } as unknown as GuildVoiceController;

  const tts: TtsAdapter = { synthesize: vi.fn(async (text: string) => toAudio(text)) };

  return {
    voiceController,
    tts,
    nextStopAck: vi.fn(() => "ack line"),
    nextSassRetort: vi.fn(() => "retort line"),
    logBotSpeech: vi.fn(),
    ...overrides,
  };
}

describe("respondToInterrupt", () => {
  it("runs the stop branch's action sequence: synthesize ack -> pause -> interject -> stop", async () => {
    const calls: string[] = [];
    const deps = createDeps();
    (deps.voiceController.pauseSpeaking as ReturnType<typeof vi.fn>).mockImplementation(() => calls.push("pause"));
    (deps.voiceController.interject as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      calls.push("interject");
    });
    (deps.voiceController.stopSpeaking as ReturnType<typeof vi.fn>).mockImplementation(() => calls.push("stop"));
    const responder = createInterruptResponder(deps);

    await responder.respondToInterrupt("stop");

    expect(deps.tts.synthesize).toHaveBeenCalledWith("ack line");
    expect(calls).toEqual(["pause", "interject", "stop"]);
    expect(deps.voiceController.resumeSpeaking).not.toHaveBeenCalled();
    expect(deps.logBotSpeech).toHaveBeenCalledWith("ack line");
  });

  it("runs the sass branch's action sequence: synthesize retort -> pause -> interject -> resume", async () => {
    const calls: string[] = [];
    const deps = createDeps();
    (deps.voiceController.pauseSpeaking as ReturnType<typeof vi.fn>).mockImplementation(() => calls.push("pause"));
    (deps.voiceController.interject as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      calls.push("interject");
    });
    (deps.voiceController.resumeSpeaking as ReturnType<typeof vi.fn>).mockImplementation(() => calls.push("resume"));
    const responder = createInterruptResponder(deps);

    await responder.respondToInterrupt("sass");

    expect(deps.tts.synthesize).toHaveBeenCalledWith("retort line");
    expect(calls).toEqual(["pause", "interject", "resume"]);
    expect(deps.voiceController.stopSpeaking).not.toHaveBeenCalled();
    expect(deps.logBotSpeech).toHaveBeenCalledWith("retort line");
  });
});
