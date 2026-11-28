import { z } from 'zod';

const booleanString = z.preprocess((value) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}, z.boolean());

/** Shared with src/logger.ts, which validates just these two fields on its own (it's constructed before the rest of env.ts's required fields are necessarily set, e.g. in tests). */
export const nodeEnvSchema = z.enum(['development', 'test', 'production']).default('development');
/** Overrides the NODE_ENV-based default (debug in development, info otherwise) — see src/logger.ts. */
export const logLevelSchema = z.enum(['debug', 'info', 'warn', 'error']).optional();

export interface DiscordGuildConfig {
  /** Human-readable label only (e.g. for logs/status) — never used to look up the guild. */
  name: string;
  guildId: string;
}

const discordGuildConfigSchema = z.object({
  name: z.string().min(1),
  guildId: z.string().min(1),
});

/** A JSON-encoded array of `{name, guildId}` objects — see ADR-0007. */
const discordGuildsSchema = z.string().transform((value, ctx) => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be valid JSON' });
    return z.NEVER;
  }

  const result = z
    .array(discordGuildConfigSchema)
    .min(1, 'must list at least one guild')
    .safeParse(parsed);
  if (!result.success) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: result.error.issues
        .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('; '),
    });
    return z.NEVER;
  }

  return result.data;
});

const envSchema = z.object({
  NODE_ENV: nodeEnvSchema,
  LOG_LEVEL: logLevelSchema,
  PORT: z.coerce.number().int().positive().default(3000),
  APP_NAME: z.string().min(1).default('Chatterbox'),
  DISCORD_BOT_TOKEN: z.string().min(1),
  DISCORD_CLIENT_ID: z.string().min(1),
  DISCORD_GUILDS: discordGuildsSchema,
  OWNER_DISCORD_USER_ID: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
  FISH_API_KEY: z.string().min(1),
  FISH_VOICE_ID: z.string().min(1),
  /** The owner's own Fish Audio voice clone — see ADR-0007 for why IS_OWNER_VOICE/OWNER_VOICE_SPEED are derived from matching FISH_VOICE_ID against this instead of their own env vars. Left unset, no FISH_VOICE_ID will ever match. */
  OWNER_FISH_VOICE_ID: z.string().default(''),
  REPLY_LANGUAGE: z.string().min(1).default('English'),
  ATTENTION_WINDOW_SECONDS: z.coerce.number().int().positive().default(600),
  /** See ADR-0005. Streaming playback shipped to cut latency but was heard to sound worse than the fully-buffered clip it replaced; default false favors audio quality until that's resolved. */
  TTS_STREAM_PLAYBACK: booleanString.default(false),
  /** Sets the bot's Discord presence to invisible on login. Purely cosmetic — the gateway connection, voice joins, and all other behavior are unaffected. */
  APPEAR_OFFLINE: booleanString.default(false),
  /** Also wakes the bot on a bare generic greeting ("hey", "hi", "sup", "what's up", ...) with no wake word needed — see `GREETING_WAKE_WORDS` in src/voice-session/wake-word.ts. Default off, since it widens false-positive risk. */
  WAKE_ON_GREETING: booleanString.default(false),
  /** How many days a transcript file under logs/ is kept before the retention sweep deletes it — see transcript-retention.ts. */
  TRANSCRIPT_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
});

export type Env = z.infer<typeof envSchema> & {
  /** Derived from FISH_VOICE_ID — see ADR-0007. */
  IS_OWNER_VOICE: boolean;
  /** Fish TTS's `prosody.speed` multiplier, applied only when IS_OWNER_VOICE is true. Derived from FISH_VOICE_ID — see ADR-0007. */
  OWNER_VOICE_SPEED: number;
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }

  const isOwnerVoice = parsed.data.FISH_VOICE_ID === parsed.data.OWNER_FISH_VOICE_ID;

  return {
    ...parsed.data,
    IS_OWNER_VOICE: isOwnerVoice,
    OWNER_VOICE_SPEED: isOwnerVoice ? 1.25 : 1,
  };
}
