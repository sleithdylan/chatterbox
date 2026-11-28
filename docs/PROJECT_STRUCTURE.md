# Project Structure

```text
src/
├── index.ts                 # Node server bootstrap (`@hono/node-server`) + starts the Discord gateway client
├── app.ts                   # Hono app factory + middleware
├── env.ts                   # Zod environment schema
├── logger.ts                # Shared Pino logger; `logger.child({ module })` replaces raw `console.*` everywhere
├── languages.ts             # Shared `LANGUAGE_CHOICES` list — `/language` and the spoken language-switch phrase both match against it
├── lib/errors.ts            # AppError + JSON error body helper
├── middleware/error-handler.ts
├── routes/
│   ├── root.ts              # GET / , POST /echo
│   └── health.ts            # GET /health
├── voice-session/           # VoiceSession orchestrator (Discord voice bot) — not HTTP-shaped, no `_module-template_` router
│   ├── voice-session.ts     # Pure orchestrator: transcript events in, action intents out
│   ├── wake-word.ts         # Fuzzy "Hey <botName>" wake-word matching
│   ├── language-switch.ts   # Fixed-phrase "speak/talk in <language>" voice trigger, matched against `LANGUAGE_CHOICES`
│   └── types.ts             # TranscriptEvent, ActionIntent, injected adapter types
├── discord-bot/             # Discord gateway client — not HTTP-shaped, no `_module-template_` router
│   ├── bot.ts               # Client setup, interaction routing, owner check
│   ├── commands.ts          # Slash command definitions + guild-scoped registration
│   ├── guild-voice-controller.ts  # Join/leave/speak on a voice channel; `isSpeaking()`/`onIdle()` drive the live pipeline; `/leave` waits for the player to go idle then discards the queue
│   ├── say-command.ts       # `/say` orchestration: guardrail → TTS adapter → playback, no STT/LLM
│   ├── voice-pipeline.ts    # Transcript event → VoiceSession → (on speak-reply) Claude → guardrail → TTS → playback; testable via fakes
│   ├── interrupt-response.ts  # InterruptResponder: executes a stop/sass interrupt decision — pause → line → log → synthesize → interject → stop-or-resume
│   ├── voice-conversation.ts  # Wires one guild's live STT/Claude/VoiceSession/TTS session together; attaches/detaches per-join speech capture; owns the active conversation transcript
│   ├── conversation-transcript.ts  # Per-session `logs/<timestamp>.txt` writer — injectable clock/append, independent of the Pino logger (see ADR-0006)
│   ├── speech-capture.ts    # Per-speaking-user Discord Opus receive → decode → Fish STT stream; real Discord I/O, manual verification only
│   ├── owner-session-commands.ts  # `/status`, `/pause`, `/resume`, `/reset`, `/language` — owner check + delegation to a session dispatcher
│   ├── owner-guard.ts       # Invoking-user-ID vs `OWNER_DISCORD_USER_ID` check
│   ├── consent-guard.ts     # Pure per-user voice-capture consent decision/state transitions (`hasConsented`/`grantConsent`/`revokeConsent`), Discord-independent
│   ├── consent-command.ts   # `/consent grant`/`/consent revoke`/`/consent forget` — delegates to consent-guard.ts, replies ephemerally
│   ├── consent-store.ts     # Thin `data/consent.json` read/write adapter for `ConsentRecord`; swallows and logs I/O errors like conversation-transcript.ts
│   ├── transcript-redaction.ts  # Pure `scrubSpeakerLines` + thin `logs/` scrub adapter for `/consent forget`
│   └── transcript-retention.ts  # Pure `isTranscriptExpired` + thin `logs/` sweep adapter, run at startup and on a recurring interval
├── stt/                     # Speech-to-text — not HTTP-shaped, no `_module-template_` router
│   ├── fish-stt-adapter.ts  # Fish Audio realtime ASR WebSocket (`transcribe-stream-1`, MessagePack frames), one stream per speaker
│   └── types.ts             # SttAdapter/SttStream/SttTranscript seam types
├── tts/                     # Text-to-speech — not HTTP-shaped, no `_module-template_` router
│   ├── fish-tts-adapter.ts  # Fish Audio plain TTS endpoint call, `FISH_VOICE_ID` as `reference_id`; returns the response body as a live stream, not a buffered Buffer
│   ├── output-guardrail.ts  # Keyword/phrase blocklist scan before any text reaches TTS
│   └── speak.ts             # Shared guardrail → TTS → playback chain, used by `/say` and the live reply pipeline
├── claude-reply/            # LLM reply generation — not HTTP-shaped, no `_module-template_` router
│   ├── claude-reply-adapter.ts  # Persona system prompt + bounded rolling memory per voice session
│   ├── claude-client.ts     # Anthropic Messages API call (Haiku-tier model), no SDK dependency
│   ├── persona.ts           # Bot persona system prompt, incl. `IS_OWNER_VOICE`-gated identity clause
│   └── types.ts             # ClaudeClient, message, and conversation-exchange types
└── _module-template_/       # Copy-paste scaffold for new route modules

tests/
└── app.test.ts              # Vitest smoke tests via `app.request`
```

## Conventions

- Keep route modules small; mount them from `app.ts` with `app.route`.
- Put shared helpers under `src/lib/`.
- Put cross-cutting middleware under `src/middleware/`.
- Copy `src/_module-template_/` when adding an HTTP domain (users, webhooks, …). Non-HTTP domains (e.g. `voice-session/`, `discord-bot/`) skip the router/schema scaffold and co-locate their own `*.test.ts` instead.

Do not grow this into Nest. Prefer Hono + small modules for edge/serverless-friendly APIs.
