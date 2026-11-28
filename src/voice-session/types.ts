export interface TranscriptEvent {
  speaker: string;
  text: string;
  isBotSpeaking: boolean;
}

export type ActionIntent =
  | { type: "speak-reply"; speaker: string; content: string }
  | { type: "interrupt-stop" }
  | { type: "interrupt-sass" }
  | { type: "ignore" };

export interface VoiceSessionAdapters {
  discord: unknown;
  stt: unknown;
  tts: unknown;
  llm: unknown;
}

/** Returns a value in [0, 1); injected so the 50/50 interrupt roll is deterministic in tests. */
export type RandomSource = () => number;

/** Returns the current time in epoch milliseconds; injected so the attention window is testable without real delays. */
export type ClockSource = () => number;
