# Glossary

Domain terms for this Discord voice bot. See `docs/agents/domain.md` for how
this file is meant to be read, and `docs/adr/` for the decisions behind some of
these terms. The bot's name comes from your own `persona-data.ts`'s `botName`.
There's no fixed default.

## botName / persona

The bot's persona: a distinct character the bot plays, not its owner speaking
through the bot, named by `persona-data.ts`'s `botName` field (there's no
built-in default, every installation names its own). `persona-data.ts` is
gitignored, so any build starting from a plain git checkout (Railway, other
CI) won't have it on disk; `scripts/generate-persona-data.mjs` writes it from
the `PERSONA_DATA_JSON` env var in that case, failing the build if neither is
present. The file always wins when both exist — the env var is purely a
build-time fallback for checkouts that can't carry the gitignored file, not a
second persona format to keep in sync. The persona always
speaks in first person as itself and never narrates in third person. It was
created by `creatorName` (also from `persona-data.ts`). Its system prompt
says so unconditionally, and instructs it to name that creator if asked who
made it, since its own name is its own identity, not a second possible answer
to that question. When the configured voice is the owner's own clone
(`IS_OWNER_VOICE=true`), the system prompt adds an explicit rule never to
claim to literally be the real person the voice belongs to.

## expression tag

A literal English bracket cue, free-form natural language rather than a fixed
vocabulary (`[happy]`, `[very excited]`, `[whispers sweetly]`, etc. are all
valid), that the bot's reply text can include to steer Fish Audio's TTS
delivery. It's wire syntax Fish's TTS model recognizes directly in the `text`
it's given, not a translated or paraphrased instruction. `EXPRESSION_TAG_EXAMPLES`
(`src/claude-reply/persona.ts`) gives the bot a curated starting style, not a
closed list. One primary emotion per sentence, optionally layered with one
secondary cue, never more than 3 bracket cues in one sentence, placed at the
start of the sentence it affects, and always literal English even when the
surrounding reply is in another language (see `REPLY_LANGUAGE`/`/language` in
`docs/CONFIGURATION.md`). `sanitizeExpressionTags`
(`src/tts/expression-tag-sanitizer.ts`) enforces that structure, tag count,
tag length, well-formed brackets, before synthesis, but never judges tag
wording. Distinct from Fish's own "emotion marker" terminology. This repo's
canonical name for the concept is "expression tag."
_Avoid_: emotion marker, emotion tag, voice tag

## wake word

The two-word phrase "Hey `<botName>`" or "Hello `<botName>`": a lead word
("Hey" or "Hello", matched case-insensitively, no fuzzy variants needed)
immediately adjacent to the bot's configured name (`persona-data.ts`'s
`botName`) or one of its tolerated near-misspellings (`wakeWordAliases`, plus
two-token mishearings via `twoTokenWakeWordAliases`, e.g. an initialism split
by punctuation, or a two-syllable name heard as two words). There's no
built-in name or alias list. Each installation tunes these to its own
`botName` by listening to a few real transcripts. Filler words may precede
the lead word, but the lead word and the wake word itself must sit adjacent
to each other, and the pair must appear within the first few words of the
transcript. The bare wake word (exact spelling only, as the transcript's
first word, no lead word needed) still works too, as its own fallback. That
shortcut never extends to the fuzzy aliases. Detected by `matchWakeWord`
(`src/voice-session/wake-word.ts`). Saying the wake word is what turns a
transcript into a trigger or an interrupt attempt; anything said without it
is ordinary conversation the bot ignores.

## attention window

The period after a wake-word trigger (configurable via `ATTENTION_WINDOW_SECONDS`,
default 10 minutes) during which further speech from anyone in the channel is
treated as addressed to the bot without needing the wake word again — not
scoped to whoever said the wake word, so the bot keeps listening to the whole
group once it's awake. Any accepted speech while the window is open
(wake-worded or implicit, from any speaker) refreshes it; once it lapses with
no new trigger, the wake word is required again. Tracked by `VoiceSession`'s
internal `lastTriggerAt` state (`src/voice-session/voice-session.ts`), using
an injectable `ClockSource` so it's testable without real delays.

## trigger

A wake-word-prefixed utterance, or any utterance made while the attention
window is open, that asks the bot to generate and speak a reply, as opposed
to an interrupt. If the bot is idle, a trigger is answered immediately; if
the bot is already speaking, it's queued (FIFO) rather than dropped, and
answered once the bot goes idle. Represented as the `speak-reply` action
intent from `VoiceSession.handleTranscript` / `VoiceSession.notifyIdle`.

## interrupt

An utterance that says "stop" or "quiet" (fuzzy-matched by
`matchInterruptWord`/`matchInterruptPhrase`, `src/voice-session/interrupt-word.ts`)
while the bot is currently speaking: either wake-word-prefixed, bare while
the attention window is open, or the stop/quiet word immediately next to the
wake word in either order ("stop `<wake word>`" or "`<wake word>` stop",
checked by `matchInterruptPhrase` regardless of attention-window state).
Resolves to one of two action intents, decided by an injectable 50/50 random
roll (`VoiceSessionDeps.random`):

- **`interrupt-stop`.** The bot speaks a short acknowledgement, then halts
  and discards only the utterance it was speaking (other queued triggers are
  unaffected).
- **`interrupt-sass`.** The bot pauses the in-progress audio, speaks a
  pre-written retort, then resumes the original audio from exactly where it
  paused (no regeneration, no restart).

A wake-word utterance (or, within the attention window, a bare one) that
says "stop"/"quiet" while the bot is _not_
currently speaking is not an interrupt. It's an ordinary trigger.

## language switch phrase

A spoken request to change the bot's reply language without the owner-only
`/language` command, e.g. "speak in Spanish" or "switch to French", matched
by `matchLanguageSwitchPhrase` (`src/voice-session/language-switch.ts`)
against the exact same fixed 12-language list `/language` offers
(`LANGUAGE_CHOICES`, `src/languages.ts`), case-insensitively. Never an
invented or free-form language name, and never LLM-interpreted. It's a fixed
phrase/vocabulary match, the same pattern as the wake word and interrupt
words. Requires the wake word first, like any other trigger; open to anyone
in the voice channel, unlike `/language` which stays owner-only. On a match,
the reply language is switched as a side effect and the utterance still
falls through to the normal trigger pipeline, so the bot's next in-character
reply, now in the new language, is the confirmation; there's no
separate fixed acknowledgement line. Same session-wide scope/persistence as
`/language`: lasts until changed again, `/leave`, or a restart.

## VoiceSession

The pure orchestrator at `src/voice-session/voice-session.ts`. It's the
feature's single primary test seam: it takes `TranscriptEvent`s (speaker,
transcribed text, whether the bot is currently speaking) and emits
`ActionIntent`s (`speak-reply`, `interrupt-stop`, `interrupt-sass`, `ignore`).
It has no direct dependency on Discord, Fish Audio, or Anthropic. Those live
behind the adapters it's constructed with (`VoiceSessionAdapters`), so its
trigger/interrupt/queueing logic is testable without any live connection.

## voice session

The lifecycle scope of one connection to a voice channel: from `/join` (or a
startup auto-join) to `/leave`. Rolling conversation memory is scoped to one
voice session; see that entry for how it's populated and cleared. Distinct
from `VoiceSession`, the orchestrator class: a voice session is the time
window; `VoiceSession` is the object that lives for that window.

## rolling conversation memory

The window of recent exchanges (`speaker`, `content`, `reply`; capped at
`MEMORY_WINDOW`, currently 6) that `createClaudeReplyAdapter`
(`src/claude-reply/claude-reply-adapter.ts`) passes as context on every
Claude call, so the bot's replies can refer back to what was just said.
Scoped to one voice session: cleared both on `/leave` and on `/reset`, never
persisted across restarts, and lives only in process memory. Controlled by
`CONVERSATION_MEMORY_ENABLED` (default `true`); when `false`, each reply is
generated from the current utterance alone, and nothing is recorded into it.
Distinct from the conversation transcript, which logs everything said
regardless of this setting.

## conversation transcript

A plain-text, human-readable `.txt` file recording every utterance spoken
aloud during one voice session: every transcribed human utterance picked up
while connected (wake-worded or not) and everything the bot actually speaks
(full replies, fixed stop/sass interjection lines, `/say` text). Each line is
prefixed with a `[HH:MM:SS]` local-time stamp and the speaker's Discord
username, or `<botName> (Bot)`. One file per voice session, named by the
session's start timestamp, written under the gitignored `logs/` folder at the
repo root, opening and closing with session start/end marker lines. A
blocked reply's deflection line appears here, since that's what's actually
spoken. The blocked raw text itself is reported only through the
application's console logging, never written to the transcript. It's entirely
separate from that console logging (debug/info/warn/error, via Pino). The
transcript is a personal record of what was said, not an operational log.

## summon

The `/summon` command: joins whichever voice channel the owner
(`OWNER_DISCORD_USER_ID`) is currently in, scanning every guild in
`DISCORD_GUILDS` in order. At most one guild can match, since a Discord user
can only be voice-connected in one guild at a time, so the scan stops at the
first match. Distinct from `/join`, which takes an explicit channel ID and
only ever considers the invoking guild. If the bot is already connected
somewhere, summoning switches to the owner's channel the same way `/leave`
followed by `/join` would (finishing any in-progress speech, then starting a
fresh conversation transcript in the new channel). If the owner isn't in a
voice channel in any configured guild, nothing is joined. Implemented by the
pure, Discord-independent `findOwnerVoiceChannel`
(`src/discord-bot/owner-summon.ts`).

## guardrail blocklist

The keyword/phrase patterns in `src/tts/output-guardrail.ts`
(`BLOCKLIST_PATTERNS`) that every LLM reply is scanned against after
generation and before it reaches TTS, the last line of defense if the
system prompt's own instruction-following fails to stop something
inappropriate. Default categories: slurs/hate speech, explicit sexual
content, real personal identifying information, false claims about real
identifiable people, illegal-activity instructions, and self-harm content. On
a hit, the blocked reply is logged (not spoken) and replaced with a fixed
deflection line (`GUARDRAIL_DEFLECTION_LINE`) for speech output. There is no
runtime or admin-UI mechanism for editing it. It's a static list in code,
edited by hand.
