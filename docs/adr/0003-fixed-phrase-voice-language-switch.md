# 0003: Fixed-phrase voice trigger for switching reply language

## Status

Accepted

## Context

`/language` already lets the owner override Echo's reply language for the
current run, but it's a slash command — only the owner can run it. There was
a request to let anyone in the voice channel switch the language too, by
just saying so out loud (e.g. "Hey Echo, speak in Spanish"), without opening
up `/language` or any other owner-only command.

## Decision

Add a second, voice-only path to the same underlying language override,
gated and matched the same way every other voice trigger in this bot is:

- **Wake word required.** The phrase only fires after "Hey Echo" (or a
  fuzzy variant), consistent with every other trigger/interrupt — never a
  bare phrase picked out of ambient conversation.
- **Fixed phrase, fixed vocabulary.** `matchLanguageSwitchPhrase`
  (`src/voice-session/language-switch.ts`) matches a small set of exact
  templates ("speak/talk in `<language>`", "switch to `<language>`") against
  the same 12-language list `/language` already offers
  (`LANGUAGE_CHOICES`, extracted to `src/languages.ts` so both paths share
  one hand-edited source of truth). No LLM-based intent recognition, and no
  language Claude or a speaker invents gets accepted.
- **No separate confirmation line.** On a match, the language is switched as
  a side effect and the utterance still falls through to the normal trigger
  pipeline. Claude's very next in-character reply comes back in the new
  language, which is the confirmation. No fixed line needed, so nothing to
  translate into 12 languages.
- **`/language` itself is untouched.** Still owner-only, still the way to
  reset back to English (`/language language:English`). This is an
  additive, open-to-anyone path alongside it, not a replacement.

## Considered options

- **Opening `/language` itself up to anyone in the voice channel**: rejected.
  The owner explicitly wants every slash command to stay owner-only; the
  request was specifically for a spoken trigger, not a permissions change on
  the command.
- **LLM-based intent recognition** (letting Claude decide from free-form
  speech whether someone wants to switch languages, and to what): rejected,
  same reasoning as ADR-0002's fixed-vocabulary choice for expression
  tags: unpredictable, and this repo's wake-word/interrupt-word pattern is
  already a deterministic fixed-phrase matcher doing the equivalent job.
- **A fixed spoken confirmation line** ("Switching to Spanish now"):
  rejected. It would need translating into all 12 languages for it to read
  naturally once spoken in the new language; letting the next normal reply
  serve as confirmation needs no new content at all.

## Consequences

- Anyone in the voice channel can switch Echo's language for everyone,
  session-wide, the same blast radius `/language` already has, just a second
  door to it. If this turns out to be too easy to abuse (repeated switching
  as a joke), the next lever is restricting it back to the owner or adding a
  cooldown, not re-opening the LLM-intent approach.
- The phrase list is static, hand-edited code, same pattern as the wake
  word, interrupt words, and the expression-tag vocabulary, with no runtime/admin
  mechanism to add new phrasings or languages.
