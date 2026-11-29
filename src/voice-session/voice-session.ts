import { matchInterruptPhrase, matchInterruptWord } from "./interrupt-word";
import { matchWakeWord, type MatchWakeWordOptions } from "./wake-word";
import type { ActionIntent, ClockSource, RandomSource, TranscriptEvent, VoiceSessionAdapters } from "./types";

interface QueuedTrigger {
  speaker: string;
  content: string;
}

/** Default attention window when a caller doesn't supply one: 10 minutes. */
const DEFAULT_ATTENTION_WINDOW_MS = 10 * 60 * 1000;

export interface VoiceSessionDeps {
  /** Decides stop vs. sass on a valid interrupt. Defaults to `Math.random`. */
  random?: RandomSource;
  /** Current time, for attention-window expiry. Defaults to `Date.now`. */
  now?: ClockSource;
  /**
   * How long after a wake-word trigger the session keeps responding to further
   * speech without requiring the wake word again. Defaults to 10 minutes.
   */
  attentionWindowMs?: number;
  /** Also wakes on a bare generic greeting, with no wake word/"Hey" needed. See `WAKE_ON_GREETING`. Defaults to false. */
  greetingWakeEnabled?: boolean;
  /** The bot's name (and primary wake word). See `persona-data.ts`'s `botName`. Required: this project has no baked-in bot name. */
  wakeWord: string;
  /** Extra single-token ASR mishearings of `wakeWord` to also match. See `persona-data.ts`'s `wakeWordAliases`. Defaults to none. */
  wakeWordAliases?: string[];
  /** Mishearings of `wakeWord` landing as two separate tokens. See `persona-data.ts`'s `twoTokenWakeWordAliases`. Defaults to none. */
  twoTokenWakeWordAliases?: Array<[string, string]>;
}

export class VoiceSession {
  private readonly queue: QueuedTrigger[] = [];
  private readonly random: RandomSource;
  private readonly now: ClockSource;
  private readonly attentionWindowMs: number;
  private readonly greetingWakeEnabled: boolean;
  private readonly wakeWordOptions: MatchWakeWordOptions;
  /** Epoch ms of the most recent trigger (explicit wake-word or implicit, within the attention window), or null before the first one. */
  private lastTriggerAt: number | null = null;

  constructor(
    private readonly adapters: VoiceSessionAdapters,
    deps: VoiceSessionDeps,
  ) {
    this.random = deps.random ?? Math.random;
    this.now = deps.now ?? Date.now;
    this.attentionWindowMs = deps.attentionWindowMs ?? DEFAULT_ATTENTION_WINDOW_MS;
    this.greetingWakeEnabled = deps.greetingWakeEnabled ?? false;
    this.wakeWordOptions = {
      wakeWord: deps.wakeWord,
      wakeWordAliases: deps.wakeWordAliases,
      twoTokenWakeWordAliases: deps.twoTokenWakeWordAliases,
    };
  }

  /**
   * Once a wake-word trigger fires, the session stays "awake" for
   * `attentionWindowMs` for anyone in the channel. Any speaker's further
   * speech is treated as addressed to the bot without needing the wake word
   * again. Any accepted speech (wake-worded or implicit, from any speaker)
   * refreshes the window; once it lapses, the wake word is required again to
   * get the bot's attention.
   */
  private isAwake(nowMs: number): boolean {
    return this.lastTriggerAt !== null && nowMs - this.lastTriggerAt < this.attentionWindowMs;
  }

  handleTranscript(event: TranscriptEvent): ActionIntent {
    // Checked first and independently of wake-word/attention-window state, so saying
    // the stop word and the wake word next to each other, in either order, always
    // cuts the bot off immediately while it's speaking, even before any attention
    // window exists from this speaker.
    if (
      event.isBotSpeaking &&
      matchInterruptPhrase(event.text, this.wakeWordOptions.wakeWord, this.wakeWordOptions.wakeWordAliases)
    ) {
      this.lastTriggerAt = this.now();
      return this.random() < 0.5 ? { type: "interrupt-stop" } : { type: "interrupt-sass" };
    }

    const { triggered, content } = matchWakeWord(event.text, {
      ...this.wakeWordOptions,
      greetingWakeEnabled: this.greetingWakeEnabled,
    });
    const nowMs = this.now();

    if (!triggered && !this.isAwake(nowMs)) {
      return { type: "ignore" };
    }

    const effectiveContent = triggered ? content : event.text.trim();
    this.lastTriggerAt = nowMs;

    if (event.isBotSpeaking) {
      if (matchInterruptWord(effectiveContent)) {
        return this.random() < 0.5 ? { type: "interrupt-stop" } : { type: "interrupt-sass" };
      }

      this.queue.push({ speaker: event.speaker, content: effectiveContent });
      return { type: "ignore" };
    }

    return { type: "speak-reply", speaker: event.speaker, content: effectiveContent };
  }

  notifyIdle(): ActionIntent {
    const next = this.queue.shift();
    if (!next) {
      return { type: "ignore" };
    }

    return { type: "speak-reply", speaker: next.speaker, content: next.content };
  }

  /** Number of wake-word triggers currently queued, waiting for the bot to go idle. Used by `/status`. */
  queueLength(): number {
    return this.queue.length;
  }
}
