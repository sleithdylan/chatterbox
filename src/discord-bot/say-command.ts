import { speak, type SpeakDeps } from "../tts/speak";

export type SayCommandDeps = SpeakDeps;

/**
 * `/say` sends text straight through the output guardrail, then to TTS and
 * playback — no STT or LLM call involved.
 */
export async function handleSayText(text: string, deps: SayCommandDeps): Promise<void> {
  await speak(text, deps);
}
