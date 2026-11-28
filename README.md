<p align="center">
  <img src="./assets/logo.svg" alt="Chatterbox" width="250" height="100" />
</p>

<p align="center"><strong>Talk to yourself. Literally.</strong></p>

<p align="center">
  Chatterbox joins a voice channel and answers back in a cloned voice, yours or any voice from Fish Audio's library. Claude handles the conversation, Fish Audio handles the voice.
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://shieldcn.dev/github/license/sleithdylan/chatterbox.svg?variant=secondary" alt="License: MIT" /></a>
  <a href="https://github.com/sleithdylan/chatterbox/commits/master"><img src="https://shieldcn.dev/github/last-commit/sleithdylan/chatterbox.svg?variant=secondary" alt="Last commit" /></a>
  <a href="https://github.com/sleithdylan/chatterbox/stargazers"><img src="https://shieldcn.dev/github/stars/sleithdylan/chatterbox.svg?variant=secondary" alt="GitHub stars" /></a>
  <a href="https://github.com/sleithdylan/chatterbox/issues"><img src="https://shieldcn.dev/github/issues/sleithdylan/chatterbox.svg?variant=secondary" alt="Open issues" /></a>
</p>

## Why

Chatterbox gives the bot a persona rather than making it a generic
assistant: it has its own name, its own backstory, and speaks in character.
The persona is entirely yours to define — name, who they are, who they know,
what they're into — there's no built-in default. See `GLOSSARY.md` for the
terms this codebase uses (wake word, attention window, trigger, interrupt,
voice session, ...).

## Getting started

```sh
git clone https://github.com/sleithdylan/chatterbox.git
cd chatterbox
cp .env.example .env
```

Fill in `.env` with your own Discord, Anthropic, and Fish Audio keys — see
the [environment variables](#environment-variables) table below for what
each one does and where to get it.

```sh
cp src/claude-reply/persona-data.example.ts src/claude-reply/persona-data.ts
```

Fill in `persona-data.ts` with your own persona details (bot name, creator
name, personality, games, friend group, current grind) — see
`src/claude-reply/persona-data-schema.ts` for the shape.

```sh
pnpm install
pnpm dev
```

The bot logs in and, once invited to a server (see
`DISCORD_CLIENT_ID`/`DISCORD_GUILDS` below), is ready to join a voice channel
and respond to its wake word.

## Environment variables

| Variable                   | Description                                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                 | Runtime environment (`development`, `production`, ...)                                                                |
| `LOG_LEVEL`                | Overrides the `NODE_ENV`-based default (debug in development, info otherwise). One of: debug, info, warn, error       |
| `PORT`                     | Port the HTTP server listens on                                                                                       |
| `APP_NAME`                 | Name reported by the HTTP server                                                                                      |
| `DISCORD_BOT_TOKEN`        | Discord bot token from the Discord Developer Portal                                                                   |
| `DISCORD_CLIENT_ID`        | Discord application (client) ID                                                                                       |
| `DISCORD_GUILDS`           | JSON array of the Discord guilds (servers) the bot operates in: `[{"name": "...", "guildId": "..."}]`                 |
| `OWNER_DISCORD_USER_ID`    | Discord user ID of the bot's owner                                                                                    |
| `ANTHROPIC_API_KEY`        | Anthropic API key for Claude                                                                                          |
| `FISH_API_KEY`             | Fish Audio API key for voice synthesis                                                                                |
| `FISH_VOICE_ID`            | Fish Audio voice ID to clone — `IS_OWNER_VOICE`/`OWNER_VOICE_SPEED` are derived from this                             |
| `REPLY_LANGUAGE`           | Default language the bot's replies are written in (changeable at runtime via `/language`)                             |
| `ATTENTION_WINDOW_SECONDS` | How long (seconds) after a wake-word trigger the bot keeps responding without needing the wake word again             |
| `TTS_STREAM_PLAYBACK`      | Stream TTS playback live instead of fully buffering first (true/false)                                                |
| `APPEAR_OFFLINE`           | Make the bot appear offline/invisible in Discord while still joining voice channels and working normally (true/false) |
| `WAKE_ON_GREETING`         | Also wake the bot on a bare generic greeting ("hey", "hi", "sup", "what's up", ...) with no wake word needed (true/false) |

See `docs/CONFIGURATION.md` for more on how these are validated and used.

## Commands

| Command              | Purpose             |
| -------------------- | ------------------- |
| `npm run dev`        | tsx watch server    |
| `npm run build`      | `tsc`               |
| `npm start`          | run `dist/index.js` |
| `npm test`           | Vitest              |
| `npm run lint`       | ESLint              |
| `npm run type-check` | `tsc --noEmit`      |

## Docs

- [Project overview](./docs/README.md)
- [Project structure](./docs/PROJECT_STRUCTURE.md)
- [API](./docs/API.md)
- [Configuration](./docs/CONFIGURATION.md)
- [Testing](./docs/TESTING.md)
- [Glossary](./GLOSSARY.md)

## Roadmap

No committed roadmap yet — this is a personal project, evolved as needs come
up. Open an issue if you have ideas.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, coding standards, and the
PR checklist.

## License

[MIT](./LICENSE)

## Contact

Dylan Sleith ([@sleithdylan](https://github.com/sleithdylan))
