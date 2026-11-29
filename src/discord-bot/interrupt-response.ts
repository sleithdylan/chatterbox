import { createAudioResource } from "@discordjs/voice";
import { logger } from "../logger";
import type { TtsAdapter } from "../tts/fish-tts-adapter";
import type { GuildVoiceController } from "./guild-voice-controller";

const log = logger.child({ module: "interrupt-response" });

export interface InterruptResponder {
  /**
   * Runs the fixed-line interrupt response: pause the main player, pick and
   * log the ack/retort line, synthesize it, interject it over the paused
   * audio, then stop (discarding the paused utterance) or resume (restoring
   * it) depending on `kind`. Never goes through the output guardrail or
   * expression-tag sanitizer. These lines are fixed, never LLM-generated.
   */
  respondToInterrupt(kind: "stop" | "sass"): Promise<void>;
}

export interface InterruptResponderDeps {
  voiceController: GuildVoiceController;
  tts: TtsAdapter;
  /** Next fixed stop-acknowledgement line, rotated. */
  nextStopAck: () => string;
  /** Next fixed sass retort line, rotated. */
  nextSassRetort: () => string;
  /** Records the line to the conversation transcript, right before synthesis. */
  logBotSpeech: (text: string) => void;
}

export function createInterruptResponder(deps: InterruptResponderDeps): InterruptResponder {
  return {
    async respondToInterrupt(kind) {
      deps.voiceController.pauseSpeaking();
      const line = kind === "stop" ? deps.nextStopAck() : deps.nextSassRetort();
      deps.logBotSpeech(line);
      log.info({ reply: line }, "Bot reply");
      const audio = await deps.tts.synthesize(line);
      await deps.voiceController.interject(createAudioResource(audio));
      if (kind === "stop") {
        deps.voiceController.stopSpeaking();
      } else {
        deps.voiceController.resumeSpeaking();
      }
    },
  };
}
