# 0009: Expand expression tags to free-form bracket cues, with structural validation

## Status

Accepted

## Context

Echo's delivery still read as flat even after fixing audio fidelity
(ADR-0008). ADR-0002 deliberately restricted Echo to a fixed, exhaustive
list of 12 bracket tags, one per reply, on the stated assumption that
Fish's TTS might not render an invented tag phrase sensibly.

That assumption turned out to be wrong: Fish's own documentation for the
S2/S2.1-Pro model family states bracket cues are free-form natural
language, not a fixed vocabulary — `[whispers sweetly]` is as valid as
`[happy]`. The same documentation recommends layering up to 2-3 cues per
sentence (one primary emotion, optionally a secondary one) and placing a
cue at the start of the sentence it affects, which ADR-0002's "at most one
tag per reply" rule was stricter than necessary for.

The real failure mode isn't "wrong word" — it's malformed structure: a
stray unmatched bracket, a cue so long it reads as part of the sentence
rather than a cue, or more cues stacked in one sentence than the model can
sensibly apply. Nothing in the pipeline checked for that before this
change; `persona.ts`'s fixed list was the only thing standing between
Claude's output and Fish's TTS.

## Decision

- Replace the fixed, exhaustive `EXPRESSION_TAG_VOCABULARY` with
  `EXPRESSION_TAG_EXAMPLES` — a curated list presented to Claude as
  examples of the style, not an enum it's restricted to.
- Relax the system-prompt instruction from "at most one tag per reply" to
  "one primary emotion per sentence, optionally layered with one secondary
  cue, never more than 3 bracket cues in one sentence," matching Fish's
  own documented guidance, and instruct cues to go at the start of the
  sentence they affect.
- Add `sanitizeExpressionTags` (`src/tts/expression-tag-sanitizer.ts`),
  run in `speak.ts` after the output guardrail and before synthesis. It
  enforces structure only, never wording: caps bracket cues at 3 per
  sentence (dropping excess ones), drops any single cue whose contents
  exceed 40 characters, and strips any stray unmatched `[`/`]` left over.

## Considered Options

- **Keep the fixed vocabulary, just add more entries to it**: rejected —
  the underlying premise (Fish needs a closed list) was never true for
  S2.1-Pro, and a longer fixed list would still reject legitimate
  free-form phrasing Fish already supports.
- **Expand wording freedom with no validation at all**: rejected — nothing
  upstream of the TTS call currently checks that Claude's bracket syntax
  is even well-formed; removing the one constraint that existed (the
  fixed list) without adding a structural check would trade a
  too-strict failure mode for an unvalidated one.
- **Validate tag text against an allow-list of approved words/phrases**:
  rejected — contradicts Fish's own free-form design; would need constant
  hand-maintenance as Claude's phrasing varies, for no documented safety
  benefit over a structural check.

## Consequences

- `persona.ts`'s `EXPRESSION_TAG_EXAMPLES` export replaces
  `EXPRESSION_TAG_VOCABULARY` — any other reference to the old export name
  needs updating alongside this change (checked: only
  `claude-reply-adapter.test.ts` referenced it).
- `sanitizeExpressionTags` only catches malformed *structure*; it cannot
  and does not judge whether a given cue's wording will render well on
  Fish's TTS — that's still only confirmable by listening live, same as
  every other audio change in this repo (per `docs/TESTING.md`).
- This supersedes ADR-0002's "fixed, exhaustive vocabulary" decision;
  ADR-0002's own consequences section is updated to point here.
