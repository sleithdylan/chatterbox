const STOP_WORDS = ["stop", "stahp", "stawp"];
const QUIET_WORDS = ["quiet", "quite", "kwiet"];

/**
 * True when `content` — the text immediately after a matched wake word —
 * starts with a fuzzy match on "stop" or "quiet". `content` must already
 * have the wake word stripped (see `matchWakeWord`), so this only matches
 * the word directly following it, never a bare "stop"/"quiet" elsewhere.
 */
export function matchInterruptWord(content: string): boolean {
  const match = /^\s*([a-zA-Z]+)\b/.exec(content);
  if (!match) {
    return false;
  }

  const [, firstWord] = match;
  const normalized = firstWord.toLowerCase();
  return STOP_WORDS.includes(normalized) || QUIET_WORDS.includes(normalized);
}
