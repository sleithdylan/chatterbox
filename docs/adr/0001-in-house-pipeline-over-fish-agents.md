# 0001: In-house STT → LLM → TTS pipeline instead of Fish Audio "Agents"

## Status

Accepted

## Context

Echo needs to listen continuously to raw Discord voice audio, detect a wake
word, transcribe speech, generate a short reply with an LLM, run that reply
through an output guardrail, and speak it back in a cloned voice — all while
tracking per-speaker state (who's talking, whether the bot is currently
speaking) so interrupts and queued triggers work correctly.

Fish Audio, the vendor already in use for voice cloning, also offers an
"Agents" product: a hosted conversational pipeline that bundles STT, LLM
orchestration, and TTS behind a single API. Using it would mean deleting most
of this bot's own pipeline code.

Fish Audio's Agents product is built for browser and phone call audio
transport: WebRTC via LiveKit for browser/app clients, and Twilio for phone
calls. Its documented SDKs are browser, React, React Native, and
telephony-oriented. There is no documented way to feed it raw audio from a
Discord voice channel (an Opus/RTP stream over Discord's voice gateway) —
Discord voice is neither a LiveKit room nor a Twilio call.

## Decision

Build the STT → wake-word → LLM → guardrail → TTS pipeline in-house, inside
this bot's own code, rather than using Fish Audio's Agents product. Fish
Audio is used only for its plain, stateless STT and TTS endpoints — not for
Agents, and not for anything that assumes a LiveKit or Twilio transport.

Concretely:

- Speech-to-text: Fish Audio's realtime WebSocket STT, one stream per
  actively-speaking Discord user (per-user audio receive from Discord's
  voice connection).
- Wake word matching, interrupt classification, trigger queueing, and
  rolling conversation memory: all live in this repo, orchestrated by
  `VoiceSession` (see [[VoiceSession]] in `GLOSSARY.md`).
- LLM reply generation: direct Claude API calls, not routed through Agents.
- Output guardrail: a local blocklist scan (see [[guardrail blocklist]]) —
  not something Agents exposes a hook for.
- Text-to-speech: Fish Audio's plain TTS endpoint, passing `FISH_VOICE_ID`
  as `reference_id`.

## Consequences

- More code to own: wake-word fuzzy matching, interrupt handling (pause/sass/
  resume), trigger queueing, and conversation memory all have to be built
  and tested here instead of being someone else's hosted behavior. The spec's
  `VoiceSession` seam exists specifically to make that code testable without
  live connections.
- No dependency on Discord voice audio ever reaching LiveKit or Twilio — the
  bot's own Discord voice connection is the only audio transport involved,
  which avoids a bridging layer that doesn't exist today.
- If Fish Audio later documents a way to bridge arbitrary/Discord-shaped
  audio into Agents, revisit this decision — the trade-off here is about
  what's bridgeable today, not a permanent rejection of Agents as a product.
- Fish Audio remains a vendor dependency regardless, just for STT/TTS rather
  than the full pipeline — switching STT/TTS vendors later doesn't require
  touching `VoiceSession` itself, since it depends only on injected adapters.
