# Deploying on Railway

This walks through self-hosting Chatterbox on [Railway](https://railway.com/)
from this repo, start to finish. For a local Docker setup instead, see
[Self-hosting](../README.md#self-hosting) in the root README.

## 1. Click deploy

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/7QI9pO?referralCode=vhr7Kx&utm_medium=integration&utm_source=template&utm_campaign=generic)

This creates a new Railway project from the prebuilt template, pointed at
this repo. Railway will ask you to sign in (GitHub login works) and name the
project.

## 2. Get your keys first

Before the bot can actually do anything, you need:

- A **Discord bot token**, client ID, your Discord user ID, and a guild ID —
  see the [Discord steps](../README.md#getting-started) in the root README.
- An **Anthropic API key** from [console.anthropic.com](https://console.anthropic.com/).
- A **Fish Audio API key** and voice ID from [fish.audio](https://fish.audio/).

Both Anthropic and Fish Audio are metered, paid APIs — running the bot costs
money on both, not just whatever Railway charges for hosting.

## 3. Set environment variables

On the new service, open the **Variables** tab and fill these in. See
[`docs/CONFIGURATION.md`](./CONFIGURATION.md) for the full reference,
defaults, and validation rules — this is the short list you actually need
to touch for a first deploy.

| Variable | Required? | Notes |
|---|---|---|
| `NODE_ENV` | recommended | set to `production` |
| `PORT` | leave unset | Railway injects its own `PORT`; don't override it unless you need a fixed value |
| `DISCORD_BOT_TOKEN` | required | from the Discord Developer Portal |
| `DISCORD_CLIENT_ID` | required | Discord application (client) ID |
| `DISCORD_GUILDS` | required | JSON array: `[{"name": "my server", "guildId": "..."}]` |
| `OWNER_DISCORD_USER_ID` | required | your own Discord user ID |
| `ANTHROPIC_API_KEY` | required | from console.anthropic.com |
| `FISH_API_KEY` | required | from fish.audio |
| `FISH_VOICE_ID` | required | a voice ID from the Fish Audio model library, or your own clone |
| `PERSONA_DATA_JSON` | required | see step 4 below |

Everything else in `docs/CONFIGURATION.md` (persona tone, language, wake-word
behavior, transcript retention, ...) has a working default and can be left
alone for now.

The bot's env validation (`src/env.ts`) fails fast on boot if a required
variable is missing — that's intentional, not a bug to work around. A
service that won't start is telling you a variable is still wrong; the fix
is to set it correctly in this tab, not to leave it blank.

## 4. Set your persona

The template's `PERSONA_DATA_JSON` variable comes prefilled with a placeholder
persona (bot name "Echo") so the first deploy succeeds without edits — but
it's a placeholder, not your bot. Replace it with a JSON object describing
your own bot, same shape as `src/claude-reply/persona-data.example.ts`:

```json
{
  "botName": "...",
  "creatorName": "...",
  "personality": "...",
  "games": ["..."],
  "friendGroup": ["..."],
  "currentGrind": "..."
}
```

See `src/claude-reply/persona-data-schema.ts` for the exact required fields.
This variable only matters for a Railway/git-based build; it's how the
build generates the gitignored `persona-data.ts` file that a local Docker
build instead reads from disk (see `scripts/generate-persona-data.mjs`).

After editing either `PERSONA_DATA_JSON` or the required variables above,
redeploy the service for the change to take effect.

## 5. Attach a volume for persistent data

Without this, `data/consent.json` (voice-capture consent grants, see
[`PRIVACY.md`](../PRIVACY.md)) is lost on every redeploy. On the service →
**Volumes** tab → **New Volume**, mount it at `/app/data` (matches the
`data` volume in `docker-compose.yml`).

`logs/` deliberately has no volume — transcripts aren't meant to persist
across restarts/redeploys, on Railway or anywhere else.

## 6. Invite the bot and check it's alive

Use the invite URL you generated in the Discord Developer Portal (see the
root README) to add the bot to your server. Railway's **Deployments** tab
shows build/boot logs; the bot also exposes `GET /health` if you want to
confirm it's up without digging through logs.

## 7. Ongoing

Redeploy from the Railway dashboard whenever you push changes to your fork,
or whenever you change a variable.
