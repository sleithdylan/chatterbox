# 0002: Fixed-vocabulary expression tags for Echo's voice delivery

## Status

Accepted

## Context

Echo's TTS output read as flat and robotic. Fish Audio's TTS endpoint
already supports inline bracket syntax (`[laughing]`, `[happy]`, etc.) on
`s2.1-pro` — the model this bot already defaults to — with no model or
endpoint change required; the markers live in the `text` field sent to the
existing `/v1/tts` call.

## Decision

Give Echo a fixed, exhaustive vocabulary of expression tags (`[laughing]`,
`[chuckling]`, `[sighing]`, `[gasping]`, `[whispering]`, `[shouting]`,
`[soft tone]`, `[emphasis]`, `[break]`, `[long-break]`, `[happy]`, `[sad]`)
via the persona system prompt, used at most once per reply and only for
genuine emotional beats. Tags stay literal English regardless of the active
`REPLY_LANGUAGE`/`/language` value, since they're wire syntax Fish's TTS
recognizes, not reply content.

## Considered Options

- **Free-form tags** (letting Claude invent bracket phrases like `[warm and
  happy]`): rejected — unpredictable delivery, with no guarantee Fish's TTS
  renders an invented phrase sensibly.
- **Prosody (`speed`/`volume`) first**: deferred, not rejected — a
  continuous delivery knob, orthogonal to discrete emotional tags; revisit
  if tags alone don't fix the "robotic" feel.
- **Switching TTS model** (`drama-3`, `s2-pro`, `s3-pro`): rejected —
  `s2.1-pro`, the current default, already documents support for this
  syntax; switching would add risk (unconfirmed tag support on some of
  those models, per Fish's own docs) for no documented benefit here.

## Consequences

- The vocabulary is static, hand-edited code (`persona.ts`), the same
  pattern as the output guardrail's blocklist — no runtime/admin mechanism
  to change it.
- If the "robotic" feel persists after tags ship, prosody (`speed`/
  `volume`) is the next lever to reach for, not a model switch.
- Re-verified after two later features widened the voice surface (the
  attention window, and voice-triggered language switching from ADR-0003):
  these boundaries still held, no drift — no `speed`/`volume` field exists
  in `fish-tts-adapter.ts`, no `model` param exists anywhere, the expression
  tag clause in `persona.ts` still rejects tags outside the fixed list and
  still keeps tags literal English regardless of the active reply language,
  and `/say`'s text option still has no choices/dropdown. (This held at the
  time it was checked; see below for what changed next.)
- **Superseded in part by ADR-0004**: prosody `speed` is no longer deferred
  — it's now active, but scoped only to the owner's own cloned voice. The
  "no `speed`/`volume` field exists in `fish-tts-adapter.ts`" note above now
  only holds for non-owner voices.
- **Superseded by ADR-0009**: this ADR's "free-form tags: rejected" call
  was based on a mistaken assumption — Fish's S2.1-Pro docs state bracket
  cues are free-form natural language by design, not a fixed set this bot
  needed to restrict. The fixed, exhaustive vocabulary and "at most one tag
  per reply" rule are replaced by a curated examples list plus a
  structural validator (`sanitizeExpressionTags`); see ADR-0009.
- **Superseded by ADR-0008**: "no `model` param exists anywhere" is no
  longer true — `model: "s2.1-pro"` is now sent explicitly on every
  request, instead of relying on Fish's undocumented HTTP default.
