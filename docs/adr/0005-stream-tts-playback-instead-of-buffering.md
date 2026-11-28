# 0005: Stream TTS playback instead of buffering the full clip first

## Status

Accepted

## Context

The owner asked how to make Echo reply faster. Of the pipeline's stages
(STT, Claude, TTS, playback), TTS was the one place Echo's own code was
discarding a latency win Fish Audio already provides: `/v1/tts` streams its
response as chunked bytes, and documents a `latency` request parameter
(`"balanced"`, the default, optimizes for lowest time-to-first-byte;
`"normal"` trades a bit more latency for audio quality) — but
`fish-tts-adapter.ts` called `response.arrayBuffer()`, which waits for the
entire clip to download before returning anything. Playback only started
once the whole file was in memory, so Fish's streaming didn't help.

Fish also offers a separate WebSocket endpoint (`/v1/tts/live`) built for
streaming text into TTS as an LLM generates it token-by-token. That doesn't
apply here: Claude's reply is already fully generated as one string before
`TtsAdapter.synthesize` is ever called, so there's no partial text to stream
in — only the resulting audio benefits from streaming out.

## Decision

Change `TtsAdapter.synthesize` to return the live response stream
(`Readable.fromWeb(response.body)`) instead of a buffered `Buffer`, and pass
it straight into `@discordjs/voice`'s `createAudioResource` unbuffered, so
Discord can start transcoding/playing as soon as the first bytes arrive
instead of waiting for the full clip. `latency: "balanced"` is also now sent
explicitly in the request body — it's Fish's own default, but naming it
keeps the choice visible in code instead of relying on an undocumented
default that could change.

**Update (first live listening test):** streaming played back worse than the
buffered clip it replaced — exactly the risk this ADR's Considered Options
section flagged for `"balanced"` mode. Two changes followed:

- `latency: "balanced"` → `"normal"`, trading a little time-to-first-byte
  for audio quality, per this ADR's own "revisit if `\"balanced\"` sounds
  worse" note.
- Streaming playback itself is now gated behind `TTS_STREAM_PLAYBACK`
  (default `false`), rather than being the only path. Buffering the full
  clip with `response.arrayBuffer()` first is the default again until
  streamed playback's quality is confirmed fine; `TtsAdapter.synthesize`
  still always returns a `Readable` either way, so callers didn't change.

## Considered Options

- **Fish's WebSocket `/v1/tts/live` endpoint**: rejected — it solves
  streaming *text in* to TTS as it's generated, which doesn't apply since
  Echo's replies are already complete strings by the time TTS is called.
  The plain REST endpoint's existing chunked response already solves
  streaming audio *out*, which is the actual bottleneck here.
- **`latency: "normal"`**: rejected for now — trades latency for quality,
  and nothing so far suggested the default `"balanced"` mode's quality is a
  problem; revisit if `"balanced"` turns out to sound worse than it reads.

## Consequences

- `TtsAdapter.synthesize`'s contract changed from `Promise<Buffer>` to
  `Promise<Readable>` — every caller (`speak.ts`, `voice-pipeline.ts`,
  `voice-conversation.ts`) and their tests were updated to match; a Buffer
  is no longer a valid `TtsAdapter` return value.
- This can only be fully confirmed by actually listening to it live in a
  voice channel — same as every other live-audio change in this repo (see
  `docs/TESTING.md`). The automated tests cover the adapter's request shape
  and that the stream's bytes round-trip correctly, not whether Discord's
  FFmpeg-based transcoding handles an incrementally-arriving MP3 stream as
  cleanly as a fully-buffered one.
- The latency win scales with reply length — Echo's replies are already
  short by design (one sentence by default, `MAX_REPLY_TOKENS = 120`), so
  the saving on any single reply is real but modest; it compounds more on
  the rarer longer replies.
- Confirmed by the first live listening test (see Update above): the latency
  win is now opt-in via `TTS_STREAM_PLAYBACK`, not the default. Audio quality
  took priority once a real quality regression was heard, consistent with
  this ADR's own flagged fallback.
