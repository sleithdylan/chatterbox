# 0011: Default REPLY_LANGUAGE to auto-detecting the speaker's language

## Status

Accepted

## Context

`REPLY_LANGUAGE` (ADR-0003's `/language`/spoken-phrase overrides sit on top
of it) defaulted to a fixed `English`, and the system prompt told Claude to
reply in that language "regardless of what language the person you're
replying to used." In a group that naturally mixes languages, or for anyone
whose first language isn't the configured default, this meant explicitly
running `/language` or saying "Hey `<botName>`, speak in `<language>`" every
time, rather than the bot just picking up on what language was actually
spoken to it.

The owner asked for the bot to reply in whatever language the person used
(e.g. English in, English out) without that extra step.

## Decision

- Added `AUTO_REPLY_LANGUAGE = "Auto"` (`src/languages.ts`), a sentinel
  reply-language value distinct from the fixed `LANGUAGE_CHOICES` list.
- `REPLY_LANGUAGE` now defaults to `Auto` instead of `English`
  (`src/env.ts`). Set it to any fixed language to keep the old
  always-this-language behavior.
- `buildReplyLanguageClause` (`src/claude-reply/persona.ts`) branches on this
  sentinel: `Auto` gets a clause telling Claude to match the speaker's
  language every turn (and to switch with them mid-conversation); any other
  value gets the original fixed-language clause, unchanged.
- `/language`'s choices (`src/discord-bot/commands.ts`) gained an `Auto`
  entry, so a fixed-language override can be undone the same way it was set.
- The spoken phrase matcher (`matchLanguageSwitchPhrase`,
  `src/voice-session/language-switch.ts`) now also accepts `auto` as a
  target alongside the fixed language list, so "Hey `<botName>`, switch to
  auto" undoes a spoken override too.

## Considered options

- **Detect language from the live ASR transcript instead of leaving it to
  Claude**: rejected. Fish's realtime ASR's language behavior isn't
  confirmed in its public docs (see persona.ts's existing note on this), and
  Claude already has to read the transcript text to generate a reply at all,
  so it's in the best position to judge the language too; no second
  detection pass needed.
- **Make `Auto` the only mode, dropping fixed-language overrides
  entirely**: rejected. A fixed override is still useful (e.g. a server
  that always wants replies in one language regardless of who's talking),
  and ADR-0003's spoken/slash-command paths already exist for it.

## Consequences

- The output guardrail's blocklist (`src/tts/output-guardrail.ts`) is still
  English-only. This was already a known limitation for any non-English
  fixed `REPLY_LANGUAGE`, and auto-detect widens how often it's reached,
  since a reply is more often in a non-English language than before.
- A speaker whose language Claude misjudges (e.g. a short ambiguous phrase)
  gets a reply in the wrong language with no fixed list to fall back on.
  Accepted as the tradeoff for not hand-maintaining a detector; `/language
  <fixed language>` is still available if auto-detect is unreliable for a
  given group.
