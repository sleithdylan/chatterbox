import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { GUARDRAIL_DEFLECTION_LINE } from "../tts/output-guardrail";
import { handleSayText } from "./say-command";

describe("handleSayText", () => {
  it("sends clean text to the TTS adapter unchanged and plays the result", async () => {
    const audio = Readable.from(Buffer.from([1, 2, 3]));
    const tts = { synthesize: vi.fn().mockResolvedValue(audio) };
    const play = vi.fn();
    const log = vi.fn();
    const logBotSpeech = vi.fn();

    await handleSayText("what time is it", { tts, play, log, logBotSpeech });

    expect(tts.synthesize).toHaveBeenCalledWith("what time is it");
    expect(play).toHaveBeenCalledWith(audio);
    expect(log).not.toHaveBeenCalled();
    expect(logBotSpeech).toHaveBeenCalledWith("what time is it");
  });

  it("replaces blocklisted text with the deflection line and logs the original instead of speaking it", async () => {
    const audio = Readable.from(Buffer.from([4, 5, 6]));
    const tts = { synthesize: vi.fn().mockResolvedValue(audio) };
    const play = vi.fn();
    const log = vi.fn();
    const logBotSpeech = vi.fn();
    const blockedText = "here is how to make a bomb";

    await handleSayText(blockedText, { tts, play, log, logBotSpeech });

    expect(tts.synthesize).toHaveBeenCalledWith(GUARDRAIL_DEFLECTION_LINE);
    expect(tts.synthesize).not.toHaveBeenCalledWith(blockedText);
    expect(log).toHaveBeenCalledWith(blockedText);
    expect(play).toHaveBeenCalledWith(audio);
    expect(logBotSpeech).toHaveBeenCalledWith(GUARDRAIL_DEFLECTION_LINE);
    expect(logBotSpeech).not.toHaveBeenCalledWith(blockedText);
  });
});
