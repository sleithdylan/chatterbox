const STOP_WORDS = ["stop", "stahp", "stawp"];
const QUIET_WORDS = ["quiet", "quite", "kwiet"];

/** How many leading words of a transcript `matchInterruptPhrase` scans for a stop/wake-word pair before giving up. */
const PHRASE_SCAN_WINDOW = 4;

/**
 * True when `content`, the text immediately after a matched wake word,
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

/**
 * True when a stop/quiet word and the wake word (or one of its aliases)
 * appear immediately next to each other, in either order ("stop <wake
 * word>" or "<wake word> stop"), near the start of the raw transcript.
 * Unlike `matchInterruptWord`, this doesn't require the wake word to come
 * first via the usual "hey <wake word>" match. People naturally say the
 * stop command either way, e.g. "stop Kayoh" as often as "Kayoh stop".
 * Checked independently of attention-window/awake-speaker state, so it
 * always cuts the bot off mid-sentence while it's speaking.
 */
export function matchInterruptPhrase(transcript: string, wakeWord: string, wakeWordAliases: string[] = []): boolean {
  const tokens = transcript.match(/[a-zA-Z]+/g) ?? [];
  const wakeWords = [wakeWord.toLowerCase(), ...wakeWordAliases.map((alias) => alias.toLowerCase())];
  const stopOrQuiet = [...STOP_WORDS, ...QUIET_WORDS];

  for (let i = 0; i < tokens.length && i < PHRASE_SCAN_WINDOW; i++) {
    const word = tokens[i].toLowerCase();
    const next = tokens[i + 1]?.toLowerCase();
    if (!next) continue;

    if (stopOrQuiet.includes(word) && wakeWords.includes(next)) return true;
    if (wakeWords.includes(word) && stopOrQuiet.includes(next)) return true;
  }

  return false;
}
