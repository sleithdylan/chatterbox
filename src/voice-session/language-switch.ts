import { AUTO_REPLY_LANGUAGE, LANGUAGE_CHOICES, type SupportedLanguage } from "../languages";

/** Fixed phrase templates, consistent with this repo's wake-word/interrupt-word pattern of exact vocabulary over free-form matching. */
const PHRASE_PATTERNS = [/^(?:speak|talk)\s+in\s+(.+)$/i, /^switch\s+to\s+(.+)$/i];

/** Candidates for the phrase's target, alongside the fixed `LANGUAGE_CHOICES`. Lets "switch to auto" undo a prior fixed-language switch. */
const SWITCH_CANDIDATES: readonly string[] = [AUTO_REPLY_LANGUAGE, ...LANGUAGE_CHOICES];

function stripTrailingPunctuation(value: string): string {
  return value.replace(/[\s.,!?;:]+$/, "");
}

/**
 * Matches a spoken request to change the bot's reply language, e.g. "speak in
 * Spanish" or "switch to French". `content` must already have the wake word
 * stripped (see `matchWakeWord`), so this needs the wake word the same way any
 * other trigger does: either said immediately before the phrase, or implied
 * by an already-open attention window for the same speaker (see
 * `VoiceSession`), never from a bare phrase picked out of ambient
 * conversation with no trigger at all. Only recognizes the exact languages
 * `/language` already offers (`src/languages.ts`) plus `AUTO_REPLY_LANGUAGE`,
 * case-insensitively, never an invented or unsupported language name.
 * Returns the matched value in its canonical casing, or null if nothing
 * matched.
 */
export function matchLanguageSwitchPhrase(content: string): SupportedLanguage | typeof AUTO_REPLY_LANGUAGE | null {
  const trimmed = content.trim();

  for (const pattern of PHRASE_PATTERNS) {
    const match = pattern.exec(trimmed);
    if (!match) {
      continue;
    }

    const candidate = stripTrailingPunctuation(match[1]).toLowerCase();
    const matched = SWITCH_CANDIDATES.find((value) => value.toLowerCase() === candidate);
    if (matched) {
      return matched as SupportedLanguage | typeof AUTO_REPLY_LANGUAGE;
    }
  }

  return null;
}
