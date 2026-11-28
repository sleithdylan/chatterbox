import { z } from "zod";

const personaGameSchema = z.object({
  game: z.string().min(1),
  description: z.string().min(1),
});

const personaDataSchema = z.object({
  /** The bot's own name — drives the system prompt and the voice wake word. */
  botName: z.string().min(1),
  creatorName: z.string().min(1),
  personalityDescription: z.string().min(1),
  games: z.array(personaGameSchema).min(1),
  friendGroup: z.array(z.string().min(1)).min(1),
  /** Optional, same shape as a `games` entry. */
  currentGrind: personaGameSchema.optional(),
  /**
   * Extra single-token ASR mishearings of `botName` to also wake on after "Hey"/"Hello"
   * (see `src/voice-session/wake-word.ts`). Tune this to your own bot's name by listening
   * to a few real transcripts — defaults to none.
   */
  wakeWordAliases: z.array(z.string().min(1)).default([]),
  /**
   * Mishearings of `botName` that land as two separate word tokens rather than one, as
   * `[first, second]` pairs (e.g. an initialism split by punctuation). Defaults to none.
   */
  twoTokenWakeWordAliases: z.array(z.tuple([z.string().min(1), z.string().min(1)])).default([]),
});

export type PersonaData = z.infer<typeof personaDataSchema>;

/**
 * Validates raw persona data against the schema, consistent with `src/env.ts`'s
 * `loadEnv()` fail-fast pattern. `loadPersonaData()` (persona-data-loader.ts) is the
 * entry point that reads the real `persona-data.ts` file and delegates here.
 */
export function parsePersonaData(data: unknown): PersonaData {
  const parsed = personaDataSchema.safeParse(data);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid persona data: ${details}`);
  }

  return parsed.data;
}
