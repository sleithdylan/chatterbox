# 0010: Reinstate OWNER_VOICE_SPEED as a tunable env var

## Status

Accepted

## Context

ADR-0004 introduced `OWNER_VOICE_SPEED` as a Zod-validated env var (default
`1.15`) specifically because it's a value the owner retunes by ear. ADR-0007
later replaced it with a value derived from `FISH_VOICE_ID` (`1.25` when
`IS_OWNER_VOICE`, `1` otherwise), trading that by-ear tunability away for one
fewer env var.

The owner asked to change the speed to `1.25` and have it be an env var
again, i.e. ADR-0004's original tradeoff was the one actually wanted for this
field.

## Decision

- `OWNER_VOICE_SPEED` is a real env var again (`z.coerce.number().min(0.5).max(2).default(1.25)`
  in `src/env.ts`), validated against Fish's documented `prosody.speed` range
  the same way ADR-0004 did it. The default moves from `1.15` to `1.25`.
- `IS_OWNER_VOICE` stays derived from `FISH_VOICE_ID`/`OWNER_FISH_VOICE_ID`.
  ADR-0007's reasoning for that one (the owner has exactly one cloned voice,
  so the flag is always recomputable) still holds; only the speed multiplier
  reverts.
- `fish-tts-adapter.ts` is unchanged. It already read `OWNER_VOICE_SPEED` off
  `Env` without caring whether the value was parsed or derived.

## Considered options

- **Keep it derived, just change the hardcoded constant to `1.25`**: rejected.
  The owner explicitly asked for an env var, not another redeploy-to-retune
  constant.

## Consequences

- One more required-to-understand (but still optional, defaulted) env var,
  undoing part of ADR-0007's env-var-count reduction. Accepted, since the
  owner valued by-ear retuning here more than the smaller var count.
