# Configuration

## Environment

Copy `.env.example` to `.env`:

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development` \| `test` \| `production` |
| `LOG_LEVEL` | unset | `debug` \| `info` \| `warn` \| `error`. Overrides the `NODE_ENV`-based default (`debug` in development, `info` otherwise) |
| `PORT` | `3000` | HTTP listen port |
| `APP_NAME` | `Chatterbox` | Service name (logs + `X-App-Name` header) |
| `DISCORD_BOT_TOKEN` | — | Discord bot token from the Discord Developer Portal |
| `DISCORD_CLIENT_ID` | — | Discord application (client) ID |
| `DISCORD_GUILDS` | — | JSON array of `{name, guildId}` objects, every Discord guild (server) the bot operates in; `name` is a human-readable label only. Interactions from any other guild are rejected. See ADR-0007 |
| `OWNER_DISCORD_USER_ID` | — | Discord user ID of the bot's owner |
| `ANTHROPIC_API_KEY` | — | Anthropic API key for Claude |
| `PERSONA` | `normal` | Which persona the bot replies in character as: `gamer-slang` or `normal`. Restart the bot for a change to take effect |
| `FISH_API_KEY` | — | Fish Audio API key for voice synthesis |
| `FISH_VOICE_ID` | — | Fish Audio voice ID to clone. `IS_OWNER_VOICE` is derived from this (true only for the owner's own cloned voice) rather than set independently. See ADR-0007 |
| `OWNER_FISH_VOICE_ID` | unset | The owner's own Fish Audio voice-clone ID. `IS_OWNER_VOICE` is derived by comparing `FISH_VOICE_ID` against this. See ADR-0007. Leave unset unless you are the owner |
| `OWNER_VOICE_SPEED` | `1` | Fish TTS's `prosody.speed` multiplier (0.5-2.0), sent only when `IS_OWNER_VOICE` is true. See ADR-0004/ADR-0010 |
| `REPLY_LANGUAGE` | `Auto` | Default reply-language mode. `Auto` matches whatever language the speaker just used, per turn (see ADR-0011); set to a fixed language (see `LANGUAGE_CHOICES` in `src/languages.ts`) to always reply in that one instead. Overridable at runtime via `/language`, or by anyone in the voice channel saying "Hey `<botName>`, speak in `<language>`" (or "switch to auto" to go back). See ADR-0003 |
| `ATTENTION_WINDOW_SECONDS` | `600` | How long after a wake-word trigger the bot keeps responding to further speech without requiring the wake word again |
| `TTS_STREAM_PLAYBACK` | `false` | Whether TTS playback streams live (lower latency) instead of fully buffering the clip first (proven audio quality). See ADR-0005 |
| `APPEAR_OFFLINE` | `false` | Sets the bot's Discord presence to invisible on login. Purely cosmetic: the gateway connection, voice joins, and all other behavior are unaffected |
| `WAKE_ON_GREETING` | `false` | When `true`, also wakes the bot on a bare generic greeting ("hey", "hi", "hello", "sup", "yo", "what's up", and equivalents in several other languages) with no wake word needed. See `GREETING_WAKE_WORDS` in `src/voice-session/wake-word.ts`. Off by default since it widens false-positive risk |
| `CONVERSATION_MEMORY_ENABLED` | `true` | Whether replies carry rolling conversation memory as context. When `false`, every reply is generated with no prior exchanges and none are recorded. See "rolling conversation memory" in `GLOSSARY.md` |
| `TRANSCRIPT_RETENTION_DAYS` | `30` | How many days a transcript file under `logs/` is kept before the retention sweep (run at startup and then on a recurring interval) deletes it. See `PRIVACY.md` and `/consent forget` |

Validation lives in `src/env.ts` (Zod). Invalid env fails fast at boot.

## Persisted state

- `data/consent.json`: per-Discord-user-ID voice-capture consent grants (`/consent grant`/`/consent revoke`), global across every guild in `DISCORD_GUILDS`. Gitignored, same convention as `logs/`. Read once at startup by `consent-store.ts`; missing file is treated as no grants. See `.scratch/voice-capture-consent/spec.md`.

## Tooling

- TypeScript strict (`tsconfig.json`)
- ESLint flat config (`eslint.config.mjs`)
- Prettier (`.prettierrc.cjs`)
- Node pin (`.node-version`)

## Scripts

See the root README for `dev`, `build`, `start`, `test`, `lint`, and `type-check`.
