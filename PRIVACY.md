# Privacy policy template

> **This is a starting template, not legal advice.** It describes what this
> bot's code actually does so a self-hoster has an accurate base to adapt.
> It is not reviewed by a lawyer and does not assert compliance with GDPR,
> CCPA, or any other specific law. If you self-host this bot for a server
> with real users, read this, adjust it for your own circumstances and
> jurisdiction, and post the result somewhere your members can find it
> before you start capturing voice. Your deployment and your server's
> compliance with whatever laws apply to it are your responsibility. See
> the project's MIT license for its "as is", no-warranty terms.

## What this bot collects

- **Voice audio.** While the bot is connected to a voice channel and a user
  has an active consent grant (`/consent grant`), the bot captures their
  speech and sends it out for transcription. The bot does not save the
  audio itself to disk.
- **Text transcripts.** The bot writes the transcribed text of what's said,
  plus its own spoken replies, to plain-text files under `logs/` on the
  host machine, one file per voice session.
- **Consent records.** The bot keeps a record of which Discord user IDs
  have granted voice-capture consent, and when, in `data/consent.json` on
  the host machine.

## Who this data is shared with

- **Fish Audio.** Receives captured voice audio for speech-to-text
  transcription, and receives the bot's reply text for text-to-speech
  synthesis back into the cloned voice.
- **Anthropic.** Receives the conversation transcript, including
  transcribed speech, to generate the bot's replies via Claude.

No other third parties receive this data from the bot itself. The
self-hoster running the bot has access to everything written to `logs/`
and `data/consent.json` on their own machine.

## How long this data is kept

The bot deletes transcript files under `logs/` once they're older than
`TRANSCRIPT_RETENTION_DAYS` days (default: **30**). It checks once on
startup and then on a recurring interval for as long as it keeps running.
A self-hoster can shorten or lengthen this period by setting
`TRANSCRIPT_RETENTION_DAYS` in their own environment. See
`docs/CONFIGURATION.md`.

Consent records in `data/consent.json` do not expire on their own; a grant
stays in effect until the user revokes or forgets it.

## How to ask for your data to be deleted

Run `/consent forget` in any server this bot is in. This:

- Revokes your voice-capture consent, same as `/consent revoke`. The bot
  stops capturing and transcribing your voice going forward.
- Removes your entry from `data/consent.json`.
- Removes every line attributed to you from every transcript file under
  `logs/`, including past sessions, not just the current one.

`/consent forget` works even if you aren't currently in a voice channel the
bot is connected to, and its reply is only visible to you. It doesn't
affect other participants' lines in a shared transcript, or the bot's own
lines.

## What this doesn't cover

- The bot already clears its in-memory conversation context (used to
  generate coherent replies within a session) when it leaves a channel or
  on `/reset`, independent of `/consent forget`.
- This template doesn't cover encryption at rest, OS-level file
  permissions, or other access controls on `data/`/`logs/`. That's left to
  the self-hoster's own infrastructure.
- Deletion/retention here is scoped per Discord user ID globally, not per
  server or channel.
- Setting `LOG_LEVEL=debug` turns on diagnostic console logging (speaker
  name, transcript length, and matched intent) that isn't written to
  `logs/`, so it's outside `TRANSCRIPT_RETENTION_DAYS` and `/consent
  forget`'s reach. It doesn't include the transcript text itself. If your
  hosting platform captures and retains console output, treat that as a
  separate retention surface you're responsible for.
