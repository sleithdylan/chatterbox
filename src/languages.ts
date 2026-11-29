/**
 * Discord hard-caps string option choices at 25; `/language` ships exactly 12.
 * Shared between `/language`'s own command definition (`src/discord-bot/commands.ts`)
 * and the spoken language-switch phrase matcher (`src/voice-session/language-switch.ts`)
 * so both recognize the exact same fixed list, hand-edited in one place.
 */
export const LANGUAGE_CHOICES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Italian",
  "Portuguese",
  "Japanese",
  "Korean",
  "Mandarin Chinese",
  "Hindi",
  "Arabic",
  "Russian",
  "Finnish",
  "Swedish",
  "Norwegian",
] as const;

export type SupportedLanguage = (typeof LANGUAGE_CHOICES)[number];

/**
 * The default `REPLY_LANGUAGE` value: match whatever language the speaker
 * just used, per turn, instead of a fixed language. See ADR-0011. Also
 * offered as a `/language` choice to switch back to auto-detect after a
 * fixed-language override. Not part of `LANGUAGE_CHOICES` (the spoken
 * "speak in `<language>`"/"switch to `<language>`" phrase only ever asks for
 * a fixed language, never for this sentinel).
 */
export const AUTO_REPLY_LANGUAGE = "Auto";
