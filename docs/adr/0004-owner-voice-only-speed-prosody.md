# 0004: Activate Fish TTS `prosody.speed`, scoped to the owner's cloned voice only

## Status

Accepted

## Context

ADR-0002 deferred prosody (`speed`/`volume`) as the next lever to reach for
if expression tags alone didn't fix Echo's "robotic" feel. After tags
shipped, the owner reported the voice still sounded flat/robotic and asked
specifically for a faster speaking pace — but only for the owner's own
cloned voice (`IS_OWNER_VOICE=true`), not for any other voice the bot might
be configured with.

Fish Audio's `/v1/tts` endpoint accepts a `prosody` object alongside `text`
and `reference_id`, with a `speed` multiplier ranging 0.5-2.0 (default 1.0).
`volume`'s valid range isn't documented by Fish; it was left untouched here
since only a speed change was requested.

## Decision

Send `prosody: { speed: OWNER_VOICE_SPEED }` on every TTS call, but only
when `IS_OWNER_VOICE` is true — gated the same way `NO_IMPERSONATION_CLAUSE`
already is in `persona.ts`. Any other configured voice gets no `prosody`
field at all, i.e. Fish's own default speed (1.0).

`OWNER_VOICE_SPEED` is a new env var (default `1.15`, Zod-validated against
Fish's own 0.5-2.0 range in `src/env.ts`), not a hardcoded constant — unlike
the expression-tag vocabulary, this is a value the owner will likely want
to retune by ear, so it follows `ATTENTION_WINDOW_SECONDS`'s pattern of a
tunable env var instead of a hand-edited code constant.

## Considered Options

- **Apply the speed multiplier to every voice, not just the owner's**:
  rejected — explicitly asked to be scoped to the owner's own cloned voice
  only; a different configured voice has no reason to inherit a speed
  tuned for this one.
- **Also activate `volume`**: deferred, not rejected — only a speed change
  was asked for, and Fish doesn't document a valid range for `volume`, so
  there's nothing to validate against yet if it's added later.
- **Hardcoding the multiplier in `fish-tts-adapter.ts`** (same pattern as
  the expression-tag vocabulary): rejected — expression tags are a fixed,
  rarely-changed vocabulary; a speed multiplier is exactly the kind of
  value that benefits from by-ear retuning without a redeploy.

## Consequences

- `fish-tts-adapter.ts` now sends a `prosody` field conditionally — this
  narrows but doesn't close ADR-0002's "no `speed`/`volume` field exists"
  consequence note, which described the state before this ADR. That note
  now only holds for non-owner voices.
- If the "robotic" feel persists even at the tuned speed, `volume` is the
  next lever to try, still scoped the same way.
