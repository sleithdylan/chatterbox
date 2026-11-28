# 0006: Separate plain-text conversation transcripts from console logging

## Status

Accepted

## Context

The owner wants a personal, human-readable record of what was actually said
in voice sessions — every human utterance picked up while connected and
everything Echo speaks aloud — kept as local `.txt` files, one per voice
session, never committed to git. Separately, the codebase's existing
`console.log`/`warn`/`error` calls (debug traces, blocked-reply warnings,
startup/shutdown messages, error reporting) needed a real logger (Pino) with
level control instead of raw `console.*`.

These look like they could be the same mechanism — both are "logging" — but
they serve different readers and different purposes. The transcript is a
product record: `[HH:MM:SS] Name: message` lines meant to be read back by a
person, scoped exactly to one voice session's audible content. The Pino
logger is an operational record: structured, leveled, scoped to the whole
process's lifetime, meant for debugging the bot's behavior, not transcribing
conversations.

## Decision

Keep two entirely independent logging mechanisms:

- **Pino** (`src/logger.ts`) handles every debug/info/warn/error console
  line across the whole codebase. Console-only, no file transport,
  `pino-pretty` in development, structured JSON in production, level
  controlled by `LOG_LEVEL`.
- **Conversation transcript** is a separate, small plain-`fs`-append writer,
  scoped to one voice session (`/join` → `/leave`), writing exactly the
  `[HH:MM:SS] Name: message` lines a person would want to read back, under
  the gitignored `logs/` folder.

Neither routes through the other. A blocked reply's raw text is reported via
Pino's warn log only; the deflection line actually spoken is what lands in
the transcript.

## Considered Options

- **Route the transcript through Pino as a second transport** (e.g. a file
  destination with a custom formatter): rejected. Pino's line-oriented
  JSON/structured model doesn't map cleanly onto hand-formatted
  `[time] Name: message` lines, and it would couple the transcript's
  lifetime (one voice session) to a logger instance meant to live for the
  whole process.
- **One unified logger for everything**: rejected for the same reason — it
  would force either the console logs into the transcript's plain-text shape
  (losing structure/levels) or the transcript into Pino's shape (losing
  human readability), when the two have genuinely different readers.

## Consequences

- Two independent pieces of logging code exist in the repo on purpose; a
  future reader should not try to merge them into one "logging system" —
  see `GLOSSARY.md`'s "conversation transcript" entry for the boundary.
- The transcript writer has no level/verbosity concept — it's an unfiltered
  record of everything audible in one session, by design (see Q6 of the
  design discussion that produced this ADR).
- Adding a new kind of console log (e.g. a new warning) never touches the
  transcript, and adding a new kind of spoken output (e.g. a new fixed line)
  never touches Pino — each change only has one place to make it.
