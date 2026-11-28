# 0008: Pin Fish's model explicitly and request lossless audio

## Status

Accepted

## Context

Echo's voice was described as sounding muffled/compressed ("talking into a
pringle can"). `fish-tts-adapter.ts` sent no `model`, `format`, or
`sample_rate` to Fish's `/v1/tts` endpoint, so all three rode Fish's
undocumented HTTP default. Fish's own SDKs disagree on what that default
even is across versions (`s1`, `s2-pro`, or `s2.1-pro`), and ADR-0002
already assumed — without the code actually enforcing it — that this bot
was on `s2.1-pro`, the only model family documented to support the
`[bracket]` tag syntax Echo's persona prompt uses.

With no `format` specified, Fish most likely returned compressed audio
(MP3) at 44.1kHz. `@discordjs/voice`'s `createAudioResource` (used with no
explicit `inputType` anywhere in this codebase, so it runs its own FFmpeg
auto-detection) then transcodes whatever it's given into the 48kHz Opus
Discord requires — meaning the audio was being lossily compressed twice,
with a sample-rate resample in between.

## Decision

Send three fields explicitly on every `/v1/tts` call:

- `model: "s2.1-pro"` — Fish's current recommended production model, and
  the one this bot's tag syntax already assumes.
- `format: "wav"` — uncompressed, per Fish's docs, removing one full lossy
  encode/decode round-trip before Discord's own Opus encoding.
- `sample_rate: 44100` — see Update below; this is the highest rate Fish's
  REST endpoint actually accepts for `wav`, not Discord's 48kHz.

WAV was chosen over raw `pcm`: Fish's docs don't state PCM's channel count
or bit depth, and guessing wrong would require also setting an explicit
`inputType` on `createAudioResource` to match. WAV carries that layout in
its own header, so FFmpeg's existing auto-detection keeps working
unchanged — no caller of `TtsAdapter.synthesize` needed to change.

**Update (first live test):** `sample_rate: 48000` returned an HTTP 400 —
`Invalid sample rate 48000 for format audio/wav. Supported sample rates:
8000, 16000, 24000, 32000, 44100`. That restriction isn't documented on any
of the WebSocket/best-practices pages this ADR's research was based on;
only live testing against the REST endpoint surfaced it. Changed to
`sample_rate: 44100`, the highest value Fish's REST endpoint accepts.
`@discordjs/voice` still resamples 44.1kHz to Discord's 48kHz on the way
out, same as before this ADR — but resampling an already-uncompressed WAV
once is a much smaller loss than this ADR's original problem (decoding a
lossy MP3 and re-encoding it), so the core fix still holds.

## Considered Options

- **`format: "pcm"`**: rejected for now — same lossless benefit as WAV, but
  with an undocumented channel count/bit depth that would have to be
  guessed and hardcoded via `createAudioResource`'s `inputType`, risking
  silently wrong playback (pitch/speed distortion) if the guess is off.
  WAV gets the same quality win with no such risk.
- **`format: "opus"`**: rejected for now — Fish's Opus output defaults to
  48kHz, which also fits Discord, but it's undocumented whether Fish's
  Opus stream is raw packets Discord's encoder could consume directly or a
  container still requiring FFmpeg. Not worth the uncertainty when WAV
  already solves the lossy-double-encode problem plainly.
- **Leaving `model` unset**: rejected — ADR-0002's tag syntax already
  assumes `s2.1-pro`; leaving the field unset let that assumption drift
  silently with Fish's own undocumented default instead of being visible
  in code.

## Consequences

- `fish-tts-adapter.test.ts` now asserts the full request body, including
  these three new fields, for every request the adapter sends.
- The adapter's non-OK-response error now includes Fish's response body,
  not just the HTTP status — this ADR's own 400 was otherwise only visible
  as a bare "status 400" in logs, with `log.error({ error }, ...)`-style
  calls elsewhere in this codebase silently dropping Error properties on
  top of that (pino only auto-serializes a key literally named `err`).
- WAV payloads are larger than MP3 over the wire to Fish, but this is a
  server-to-server API call, not a bandwidth-constrained client, so the
  trade favors quality.
- This can only be fully confirmed by listening to it live in a voice
  channel, same as every other audio change in this repo (per
  `docs/TESTING.md`) — automated tests cover the request shape, not
  whether it actually sounds less compressed.
- If Fish ever documents raw `pcm`'s exact layout, or confirms `opus`'s
  wire format, either could be revisited as a smaller-payload alternative
  to WAV with the same quality properties.
