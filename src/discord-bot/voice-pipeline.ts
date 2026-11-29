import type { ClaudeReplyAdapter } from "../claude-reply/claude-reply-adapter";
import { logger } from "../logger";
import { FishInsufficientCreditsError } from "../tts/fish-tts-adapter";
import { speak, type SpeakDeps } from "../tts/speak";
import { matchLanguageSwitchPhrase } from "../voice-session/language-switch";
import type { ActionIntent, TranscriptEvent } from "../voice-session/types";
import type { VoiceSession } from "../voice-session/voice-session";
import type { InterruptResponder } from "./interrupt-response";

const log = logger.child({ module: "voice-pipeline" });

export interface VoicePipelineDeps extends SpeakDeps {
  session: VoiceSession;
  claude: ClaudeReplyAdapter;
  /** Next fixed fallback line for a failed Claude reply, rotated, never LLM-generated. */
  nextClaudeFailureLine: () => string;
  /** Runs the fixed-line response for a stop or sass interrupt. */
  interruptResponder: InterruptResponder;
  /** When true (set by `/pause`), wake-word triggers are ignored outright and queued triggers are not drained. */
  isPaused: () => boolean;
  /** Overrides the reply language for the current run, same as `/language`. Invoked when a spoken language-switch phrase matches. */
  setLanguage: (language: string) => void;
  /** Records a raw transcribed utterance to the conversation transcript, regardless of trigger match or pause state. */
  logHumanSpeech: (speaker: string, text: string) => void;
  /** Called instead of letting the error bubble when a TTS call fails because Fish Audio's account ran out of credit. */
  onInsufficientCredits: () => void;
}

async function dispatchIntent(intent: ActionIntent, deps: VoicePipelineDeps): Promise<void> {
  switch (intent.type) {
    case "speak-reply": {
      const matchedLanguage = matchLanguageSwitchPhrase(intent.content);
      if (matchedLanguage) {
        deps.setLanguage(matchedLanguage);
      }
      let replyText: string;
      try {
        replyText = await deps.claude.reply(intent.speaker, intent.content);
      } catch (error) {
        log.error({ error }, "Claude reply failed; speaking fallback line");
        replyText = deps.nextClaudeFailureLine();
      }
      await speak(replyText, deps);
      return;
    }
    case "interrupt-stop":
      await deps.interruptResponder.respondToInterrupt("stop");
      return;
    case "interrupt-sass":
      await deps.interruptResponder.respondToInterrupt("sass");
      return;
    case "ignore":
      return;
  }
}

/** `dispatchIntent`, but a Fish Audio insufficient-credits failure is reported instead of left to bubble up and go unseen. */
async function fulfillIntent(intent: ActionIntent, deps: VoicePipelineDeps): Promise<void> {
  try {
    await dispatchIntent(intent, deps);
  } catch (error) {
    if (error instanceof FishInsufficientCreditsError) {
      log.error({ error }, "Fish Audio TTS out of credit; notifying instead of speaking");
      deps.onInsufficientCredits();
      return;
    }
    throw error;
  }
}

/**
 * Feeds one transcribed utterance through the VoiceSession seam from ticket
 * 02 and, on a `speak-reply` intent, drives Claude (with rolling memory) →
 * output guardrail → TTS → playback, the live end-to-end chain from
 * ticket 06.
 */
export async function handleTranscriptEvent(event: TranscriptEvent, deps: VoicePipelineDeps): Promise<void> {
  deps.logHumanSpeech(event.speaker, event.text);
  if (deps.isPaused()) return;
  const intent = deps.session.handleTranscript(event);
  // TEMPORARY DIAGNOSTIC LOGGING: remove once wake-word matching against live
  // Fish ASR output is confirmed working again. Logs only the text's length, not
  // its content — debug-level output isn't covered by TRANSCRIPT_RETENTION_DAYS
  // or /consent forget, so the transcript itself must never land here.
  log.debug(`transcript from ${event.speaker} (${event.text.length} chars) -> intent ${intent.type}`);
  await fulfillIntent(intent, deps);
}

/** Called once the bot finishes speaking, to drain a queued trigger (if any) through the same chain. */
export async function handleBotIdle(deps: VoicePipelineDeps): Promise<void> {
  if (deps.isPaused()) return;
  await fulfillIntent(deps.session.notifyIdle(), deps);
}
