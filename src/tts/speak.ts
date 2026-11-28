import type { Readable } from "node:stream";
import { sanitizeExpressionTags } from "./expression-tag-sanitizer";
import type { TtsAdapter } from "./fish-tts-adapter";
import { applyOutputGuardrail } from "./output-guardrail";

export interface SpeakDeps {
  tts: TtsAdapter;
  play: (audio: Readable) => void | Promise<void>;
  log: (blockedText: string) => void;
  /** Records the actual post-guardrail text to the conversation transcript, right before synthesis. */
  logBotSpeech: (text: string) => void;
}

/** Runs text through the output guardrail, then expression-tag sanitizing, then TTS, then playback — shared by `/say` and the live wake-word reply chain. */
export async function speak(text: string, deps: SpeakDeps): Promise<void> {
  const { textToSpeak } = applyOutputGuardrail(text, { log: deps.log });
  const sanitizedText = sanitizeExpressionTags(textToSpeak);
  deps.logBotSpeech(sanitizedText);
  const audio = await deps.tts.synthesize(sanitizedText);
  await deps.play(audio);
}
