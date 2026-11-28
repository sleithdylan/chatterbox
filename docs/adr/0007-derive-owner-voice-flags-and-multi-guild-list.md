# 0007: Derive owner-voice flags from FISH_VOICE_ID; replace DISCORD_GUILD_ID with a guild list

## Status

Accepted

## Context

The owner wanted to trim the number of env vars without changing behavior,
plus support the bot being in more than one Discord server at once.

Two separate env vars, `IS_OWNER_VOICE` and `OWNER_VOICE_SPEED` (introduced
by ADR-0004), existed only to answer "is `FISH_VOICE_ID` the owner's own
cloned voice, and if so how fast should it speak?" The owner has exactly one
cloned voice ID in practice, so both
values are fully determined by `FISH_VOICE_ID` already — the separate vars
just duplicated a fact the owner would otherwise have to keep in sync by
hand.

Separately, `DISCORD_GUILD_ID` assumed exactly one guild. `registerGuildCommands`
registered slash commands to only that guild, and — independent of this env
var — `handleJoin` in `bot.ts` was passing that same single configured ID as
the `guildId` for the voice connection, ignoring which guild the `/join`
command actually came from. That second part was latent: with only one
guild configured it happened to be harmless, but it meant the bot could
never have correctly supported more than one guild even before this change.

## Decision

- Hardcode the owner's voice ID as `OWNER_FISH_VOICE_ID` in `src/env.ts`.
  `loadEnv` now derives `IS_OWNER_VOICE` (`FISH_VOICE_ID === OWNER_FISH_VOICE_ID`)
  and `OWNER_VOICE_SPEED` (`1.25` when true, `1` otherwise) instead of
  reading them from `process.env`. This reverses ADR-0004's choice to keep
  `OWNER_VOICE_SPEED` a by-ear-tunable env var — one fewer env var mattered
  more than by-ear retuning without a redeploy. Both remain ordinary fields
  on `Env`, computed rather than parsed, so every existing call site
  (`claude-reply-adapter.ts`, `persona.ts`, `fish-tts-adapter.ts`) is
  unchanged.
- Replace `DISCORD_GUILD_ID` with `DISCORD_GUILDS`, a JSON-encoded array of
  `{name, guildId}` objects, parsed by a Zod `transform` in `src/env.ts`
  (fails fast on invalid JSON, a non-array, or an empty array — same
  fail-fast posture as every other required env var). `name` is a
  human-readable label only; nothing resolves a guild by name.
- `registerGuildCommands` now registers the same command set to every
  guild in `DISCORD_GUILDS`.
- `handleJoin` now reads the guild ID from the interaction itself
  (`interaction.guildId`) instead of an env var — fixing the latent bug
  above as a side effect of removing the single-guild assumption.
- A new `isKnownGuild` guard (`src/discord-bot/guild-guard.ts`, mirroring
  `owner-guard.ts`'s `isOwner`) rejects any interaction from a guild not in
  `DISCORD_GUILDS`, before the existing owner check runs.

## Considered Options

- **Keep `IS_OWNER_VOICE`/`OWNER_VOICE_SPEED` as env vars, just default them
  from `FISH_VOICE_ID` if unset**: rejected — the owner explicitly wants
  these removed, not merely defaulted; a value that's always derivable
  shouldn't still be settable and risk drifting from `FISH_VOICE_ID`.
- **A comma-separated list of bare guild IDs instead of JSON objects**:
  rejected — the owner specifically wants a human-readable `name` alongside
  each ID, which doesn't fit a flat list.
- **Letting the bot operate in any guild it's added to, with `DISCORD_GUILDS`
  only controlling command registration**: rejected — matches today's
  implicit single-guild behavior less closely, and risks the bot silently
  responding in a server it was invited to but never configured for.

## Consequences

- If the owner's voice ID ever changes, `OWNER_FISH_VOICE_ID` in `src/env.ts`
  must be updated by hand — same tradeoff ADR-0002 already accepted for the
  expression-tag vocabulary, now extended to this value.
- Supporting a genuinely concurrent multi-guild voice session (more than one
  voice connection live at once) is still out of scope — there's still a
  single `GuildVoiceController` instance app-wide. `DISCORD_GUILDS` only
  controls which guilds the bot will register commands to and accept
  interactions from; `/join` still connects to at most one voice channel at
  a time, same as before.
