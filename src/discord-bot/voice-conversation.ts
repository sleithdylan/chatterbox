import { createAudioResource, type VoiceReceiver } from "@discordjs/voice";
import { createAnthropicClient } from "../claude-reply/claude-client";
import { createClaudeReplyAdapter, type ClaudeReplyAdapter } from "../claude-reply/claude-reply-adapter";
import { loadPersonaData } from "../claude-reply/persona-data-loader";
import type { Env } from "../env";
import { logger } from "../logger";
import { createFishSttAdapter, defaultCreateSocket } from "../stt/fish-stt-adapter";
import type { TtsAdapter } from "../tts/fish-tts-adapter";
import { VoiceSession } from "../voice-session/voice-session";
import type { ConversationTranscript } from "./conversation-transcript";
import type { GuildVoiceController } from "./guild-voice-controller";
import { createInterruptResponder } from "./interrupt-response";
import { CLAUDE_FAILURE_LINES, createLineRotation, SASS_RETORTS, STOP_ACKS } from "./interrupt-lines";
import { wireSpeechCapture } from "./speech-capture";
import { handleBotIdle, handleTranscriptEvent, type VoicePipelineDeps } from "./voice-pipeline";

const log = logger.child({ module: "voice-conversation" });

/**
 * Fish's realtime ASR can commit a transcript mid-question on a brief pause,
 * before the speaker is actually done. Reacting to every commit immediately
 * means replying to a half-finished fragment. Holding each speaker's commits
 * for this long lets a same-speaker follow-up merge into one utterance instead
 * of firing a reply per fragment.
 */
const TRANSCRIPT_DEBOUNCE_MS = 700;

export interface VoiceConversation {
  readonly claude: ClaudeReplyAdapter;
  /** Wires per-user speech capture for one voice connection, replacing any previously attached receiver. */
  attachReceiver(
    receiver: VoiceReceiver,
    resolveSpeaker: (userId: string) => string,
    isBot: (userId: string) => boolean,
  ): void;
  /** Detaches whatever speech capture is currently attached, if any. */
  detach(): void;
  /** Stops acting on wake-word triggers without disconnecting or clearing memory. */
  pause(): void;
  /** Re-enables wake-word listening, picking back up with memory intact. */
  resume(): void;
  /** Number of wake-word triggers currently queued, waiting for the bot to go idle. */
  getQueuedTriggerCount(): number;
  /** Overrides the reply language for the current run only; reverts to `REPLY_LANGUAGE` on restart. Leaves rolling memory untouched. */
  setLanguage(language: string): void;
  getLanguage(): string;
  /** Points human/bot speech logging at the given session's transcript, or detaches it (undefined) when no session is active. */
  setTranscript(transcript: ConversationTranscript | undefined): void;
  /** The transcript currently wired up via `setTranscript`, or undefined when no session is active. */
  getTranscript(): ConversationTranscript | undefined;
}

/**
 * One live wake-word conversation, scoped to a guild's voice session: STT →
 * VoiceSession (ticket 02) → Claude reply (ticket 05) → output guardrail →
 * TTS (ticket 04) → playback, with overlapping triggers queued while the
 * bot speaks and drained on idle. This is the "full live pipeline" ticket
 * 06 wires together.
 */
export function createVoiceConversation(
  env: Env,
  voiceController: GuildVoiceController,
  ttsAdapter: TtsAdapter,
  hasConsented: (userId: string) => boolean,
  onInsufficientCredits: () => void,
): VoiceConversation {
  const sttAdapter = createFishSttAdapter(env, {
    createSocket: defaultCreateSocket,
    onError: (error) => log.error({ error }, "Fish STT socket error"),
  });
  let replyLanguage = env.REPLY_LANGUAGE;
  const personaData = loadPersonaData();
  const claude = createClaudeReplyAdapter(env, createAnthropicClient(env), () => replyLanguage, personaData);
  const session = new VoiceSession(
    { discord: voiceController, stt: sttAdapter, tts: ttsAdapter, llm: claude },
    {
      attentionWindowMs: env.ATTENTION_WINDOW_SECONDS * 1000,
      greetingWakeEnabled: env.WAKE_ON_GREETING,
      wakeWord: personaData.botName,
      wakeWordAliases: personaData.wakeWordAliases,
      twoTokenWakeWordAliases: personaData.twoTokenWakeWordAliases,
    },
  );

  let paused = false;
  const setLanguage = (language: string): void => {
    replyLanguage = language;
  };

  let activeTranscript: ConversationTranscript | undefined;
  const logBotSpeech = (text: string) => activeTranscript?.logBot(text);

  const interruptResponder = createInterruptResponder({
    voiceController,
    tts: ttsAdapter,
    nextStopAck: createLineRotation(STOP_ACKS),
    nextSassRetort: createLineRotation(SASS_RETORTS),
    logBotSpeech,
  });

  const pipelineDeps: VoicePipelineDeps = {
    session,
    claude,
    tts: ttsAdapter,
    // `audio` is already a live stream from the TTS adapter. Passing it straight to
    // createAudioResource (rather than buffering it first) is what lets playback start
    // before the whole clip has downloaded.
    play: (audio) => voiceController.speak(createAudioResource(audio)),
    interruptResponder,
    nextClaudeFailureLine: createLineRotation(CLAUDE_FAILURE_LINES),
    log: (blockedText) => log.warn({ blockedText }, "Blocked reply"),
    isPaused: () => paused,
    setLanguage,
    logHumanSpeech: (speaker, text) => activeTranscript?.logHuman(speaker, text),
    logBotSpeech,
    onInsufficientCredits,
  };

  voiceController.onIdle(() => {
    handleBotIdle(pipelineDeps).catch((error: unknown) => {
      log.error({ error }, "Failed to process a queued trigger");
    });
  });

  let detachCurrentReceiver: (() => void) | undefined;

  const pendingTranscripts = new Map<string, { text: string; timer: NodeJS.Timeout }>();

  const dispatchTranscript = (speaker: string, text: string): void => {
    handleTranscriptEvent({ speaker, text, isBotSpeaking: voiceController.isSpeaking() }, pipelineDeps).catch(
      (error: unknown) => {
        log.error({ err: error }, "Failed to process a live transcript");
      },
    );
  };

  const clearPendingTranscripts = (): void => {
    for (const { timer } of pendingTranscripts.values()) {
      clearTimeout(timer);
    }
    pendingTranscripts.clear();
  };

  return {
    claude,
    attachReceiver(receiver, resolveSpeaker, isBot) {
      detachCurrentReceiver?.();
      detachCurrentReceiver = wireSpeechCapture({
        receiver,
        stt: sttAdapter,
        resolveSpeaker,
        isBot,
        hasConsented,
        onTranscript: (speaker, text) => {
          const pending = pendingTranscripts.get(speaker);
          if (pending) {
            clearTimeout(pending.timer);
          }

          const mergedText = pending ? `${pending.text} ${text}` : text;
          const timer = setTimeout(() => {
            pendingTranscripts.delete(speaker);
            dispatchTranscript(speaker, mergedText);
          }, TRANSCRIPT_DEBOUNCE_MS);

          pendingTranscripts.set(speaker, { text: mergedText, timer });
        },
        onError: (error) => log.error({ error }, "Speech capture error"),
      });
    },
    detach() {
      detachCurrentReceiver?.();
      detachCurrentReceiver = undefined;
      clearPendingTranscripts();
    },
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
    },
    getQueuedTriggerCount() {
      return session.queueLength();
    },
    setLanguage,
    getLanguage() {
      return replyLanguage;
    },
    setTranscript(transcript) {
      activeTranscript = transcript;
    },
    getTranscript() {
      return activeTranscript;
    },
  };
}
