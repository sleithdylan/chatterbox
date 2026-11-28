/** Lead words of the trigger phrase, matched case-insensitively. Every live test transcript heard these correctly, so no fuzzy variants are needed for them. */
const LEAD_WORDS = ["hey", "hello"];

/** How many leading words of a transcript the matcher scans for a "hey <wake word>" pair before giving up. */
const SCAN_WINDOW = 4;

/**
 * Generic greetings that, when `WAKE_ON_GREETING` is enabled, wake the bot on
 * their own — no bot name/"Hey" needed at all. This exists because ASR
 * sometimes mangles the bot's name itself into something unrecognizable (e.g.
 * "Hey <name>, hello" coming back as just "hello"), so requiring any variant
 * of the name to survive transcription misses those turns entirely.
 * Best-effort coverage of English and other languages' single-word
 * greetings — not exhaustive.
 */
const GREETING_WAKE_WORDS = [
  "hi",
  "hey",
  "hello",
  "hiya",
  "heya",
  "yo",
  "sup",
  "howdy",
  "hola",
  "bonjour",
  "salut",
  "ciao",
  "hallo",
  "ola",
  "konnichiwa",
  "ohayo",
  "nihao",
  "annyeong",
  "namaste",
  "shalom",
  "merhaba",
  "selam",
  "salve",
  "hej",
  "hei",
  "zdravo",
  "ahoj",
  "privet",
  "jambo",
  "salaam",
];

/** Multi-word greetings, as their tokenized form (apostrophes split off as their own token). */
const GREETING_WAKE_PHRASES: string[][] = [
  ["what", "s", "up"],
  ["whats", "up"],
  ["what", "up"],
];

export interface WakeWordMatch {
  triggered: boolean;
  content: string;
}

interface Token {
  word: string;
  /** Index into the original transcript one past the token's last character. */
  end: number;
}

function tokenize(transcript: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /[a-zA-Z]+/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(transcript)) !== null) {
    tokens.push({ word: match[0], end: match.index + match[0].length });
  }
  return tokens;
}

function extractContent(transcript: string, matchEnd: number): string {
  const rest = transcript.slice(matchEnd);
  return rest.replace(/^[\s,.!?;:]*/, "").trimEnd();
}

/**
 * Matches "<lead word> <wake word>" near the start of a transcript — the lead
 * word ("Hey" or "Hello") and the wake word must be adjacent tokens
 * (punctuation/pauses between them are tolerated since they aren't tokens,
 * but an intervening filler word is not, since it becomes its own token).
 * Filler words may precede the lead word within the first `SCAN_WINDOW`
 * words; beyond that the matcher gives up.
 *
 * `twoTokenWakeWordAliases` handles mishearings that land as two separate
 * tokens instead of one (e.g. an initialism broken apart by punctuation, or a
 * two-syllable name heard as two words), so they can match even though they
 * can't appear as a single entry in `wakeWordAliases`.
 *
 * The bare wake word (exact spelling, first word, no lead word needed) also
 * works on its own, as a fallback — it never widens to the fuzzy aliases.
 */
export interface MatchWakeWordOptions {
  /** The bot's name (or whatever word it should wake on). Matched case-insensitively. */
  wakeWord: string;
  /**
   * Extra single-token mishearings of `wakeWord` to also match after a lead
   * word (e.g. ASR mishearings you've observed for your bot's name). Tune
   * this to your own `wakeWord` — defaults to none.
   */
  wakeWordAliases?: string[];
  /**
   * Mishearings of `wakeWord` that land as two separate word tokens rather
   * than one, as `[first, second]` pairs. Defaults to none.
   */
  twoTokenWakeWordAliases?: Array<[string, string]>;
  /**
   * When true, also wakes on a bare generic greeting (see
   * `GREETING_WAKE_WORDS`/`GREETING_WAKE_PHRASES`) with no wake word/"Hey"
   * needed — set from the `WAKE_ON_GREETING` env var. Checked only as a
   * fallback, after the name-based matches below.
   */
  greetingWakeEnabled?: boolean;
}

/**
 * Matches a bare greeting (e.g. "Hello", "What's up") near the start of a
 * transcript, filler words tolerated the same way `matchWakeWord` tolerates
 * them before "Hey". Exported separately so it can be unit-tested on its own.
 */
export function matchGreetingWake(transcript: string): WakeWordMatch {
  const tokens = tokenize(transcript);
  const maxIndex = SCAN_WINDOW - 1;

  for (let i = 0; i <= maxIndex && i < tokens.length; i++) {
    for (const phrase of GREETING_WAKE_PHRASES) {
      const slice = tokens.slice(i, i + phrase.length);
      if (slice.length === phrase.length && slice.every((token, j) => token.word.toLowerCase() === phrase[j])) {
        return { triggered: true, content: extractContent(transcript, slice[slice.length - 1].end) };
      }
    }

    if (GREETING_WAKE_WORDS.includes(tokens[i].word.toLowerCase())) {
      return { triggered: true, content: extractContent(transcript, tokens[i].end) };
    }
  }

  return { triggered: false, content: "" };
}

export function matchWakeWord(transcript: string, options: MatchWakeWordOptions): WakeWordMatch {
  const bareWakeWord = options.wakeWord.toLowerCase();
  const wakeWords = [bareWakeWord, ...(options.wakeWordAliases ?? []).map((alias) => alias.toLowerCase())];
  const twoTokenWakeVariants = options.twoTokenWakeWordAliases ?? [];

  const tokens = tokenize(transcript);

  if (tokens.length > 0 && tokens[0].word.toLowerCase() === bareWakeWord) {
    return { triggered: true, content: extractContent(transcript, tokens[0].end) };
  }

  const maxHeyIndex = SCAN_WINDOW - 1;

  for (let i = 0; i <= maxHeyIndex && i + 1 < tokens.length; i++) {
    const heyToken = tokens[i];
    const wakeToken = tokens[i + 1];

    if (!LEAD_WORDS.includes(heyToken.word.toLowerCase())) {
      continue;
    }

    const secondToken = tokens[i + 2];
    const firstWord = wakeToken.word.toLowerCase();
    const secondWord = secondToken?.word.toLowerCase();
    const twoTokenMatch = twoTokenWakeVariants.some(([first, second]) => firstWord === first && secondWord === second);
    if (twoTokenMatch && secondToken) {
      return { triggered: true, content: extractContent(transcript, secondToken.end) };
    }

    if (!wakeWords.includes(wakeToken.word.toLowerCase())) {
      continue;
    }

    return { triggered: true, content: extractContent(transcript, wakeToken.end) };
  }

  if (options.greetingWakeEnabled) {
    return matchGreetingWake(transcript);
  }

  return { triggered: false, content: "" };
}
