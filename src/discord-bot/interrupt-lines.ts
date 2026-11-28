/**
 * Fixed, pre-written interrupt lines — never LLM-generated, so there's no
 * added mid-speech latency and nothing that could slip past the output
 * guardrail.
 */
export const STOP_ACKS: readonly string[] = ["Okay, okay, I'll stop.", "Alright, zipping it.", "Fine, quiet now."];

/** Fixed fallback lines spoken when Claude fails to produce a reply (refusal, empty completion, API error) — never LLM-generated, so they can't fail the same way. */
export const CLAUDE_FAILURE_LINES: readonly string[] = [
  "lagged out, didn't catch that",
  "bruh my mic cut, say again",
  "sorry chat, missed that one",
  "my bad, got clapped mid-sentence, what'd you say",
  "yo you got desynced, run it again",
  "sorry, tabbed out for a sec, say that again",
  "didn't hear you, you on mute or something",
  "ping spiked, missed what you said",
  "respawning brain, say it again",
  "sorry G, didn't load in fast enough, repeat?",
  "audio desync, what'd you say",
  "my bad, got focused on the minimap, say again",
  "didn't catch that, chat's too loud",
  "sorry, afk for a sec, run that by me again",
  "connection hiccuped, say that one more time",
];

export const SASS_RETORTS: readonly string[] = [
  "Oh, you really thought that would work?",
  "Cute. Anyway, as I was saying—",
  "Nice try, I'm not done yet.",
  "Interrupting me? Bold choice.",
  "Not today, chief.",
  "Hard pass on stopping.",
];

/** Returns a function that yields each line in order, looping back to the start — never random. */
export function createLineRotation(lines: readonly string[]): () => string {
  let index = 0;
  return () => {
    const line = lines[index % lines.length];
    index += 1;
    return line;
  };
}
