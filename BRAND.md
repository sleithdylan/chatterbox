# Chatterbox — Brand Brief

## Positioning

Chatterbox is a self-hosted Discord bot that joins a voice channel and talks back in a cloned voice — your own, or any voice picked from Fish Audio's library — using Claude for conversation and Fish Audio for speech. It's BYO-keys: a user supplies their own Discord, Anthropic, and Fish Audio credentials and runs it themselves, from a local machine or the cloud. It's not a hosted service or a product with an app of its own — it's open source, and the GitHub repo is the entire surface anyone will see: README, setup docs, a social preview card. The reason it's worth building at all is the moment it produces — a user hearing their own cloned voice answer them in a voice channel, and their friends reacting like it's a magic trick. Consent is load-bearing to that moment: nobody is transcribed or spoken to until they explicitly `/consent grant`, and they can `/consent revoke` at any time. The brand has to carry that "wait, that's actually me" delight without ever tipping into hype, because the appeal is personal and a little uncanny, not technological.

## Personality

**Playful** — The bot is a toy for hanging out with friends, not a utility. Copy and visuals can wink at the "I just heard myself talk" novelty instead of staying deadpan about it.

**Warm** — The whole point is a familiar voice, often literally your own or a friend's. Nothing about the brand should feel clinical, corporate, or enterprise-grade.

**Quiet** — One mark, one README, no marketing push. It should look confident and settled without raising its voice — closer to a well-made tool's GitHub page than a product launch.

## Do

- Let the "that's actually me" voice-clone moment be the emotional center of any copy or imagery — it's the one feeling this whole brand exists to carry (Q3).
- Keep the brand entirely inside the GitHub repo: README header, badges, one social preview card. There is no site or app screen to design for (Q7).
- Keep the visual register warm and quiet — soft edges, restrained color, nothing shouting for attention (Q8).
- Name the setup plainly: `DISCORD_BOT_TOKEN`, `ANTHROPIC_API_KEY`, `FISH_API_KEY`, `FISH_VOICE_ID`. BYO-keys honesty about what the user has to bring is part of the personality, not just documentation (Q1).
- Keep the mark to one simple, flat shape. It only ever needs to work at README-header size (Q9).

## Mark

The logo is a circle face: two dot eyes, and a mouth made of a two-hump audio wave instead of a plain smile curve. It keeps the playful, slightly uncanny "face" read while tying directly back to voice/sound rather than a generic smiley — the wave is a literal waveform, not just a curved line. Single color, no fill beyond the eyes and mouth stroke, works as small as a README header icon or a favicon.

## Final decisions

- **Type**: Space Grotesk for headings, Sora for body.
- **Color**: the "Quiet Hour" palette — muted teal primary (`oklch(52% 0.09 195)`), soft peach accent, full neutral/semantic scale in BRAND color exploration.
- **Tagline**: "Talk to yourself. Literally."
- **Subheading**: "Chatterbox joins a voice channel and answers back in a cloned voice, yours or any voice from Fish Audio's library. Claude handles the conversation, Fish Audio handles the voice."

## Don't

- Don't reach for AI-hype language ("powerful," "intelligent," "next-gen"). The appeal is personal and a little uncanny, not a technology pitch (Q2, Q3).
- Don't design a marketing site, landing page, or in-app UI — none exists, and building brand assets for one wastes the scope (Q7).
- Don't default to Inter for the heading face; the user already finds it overused and wants the mark to feel distinct (Q9).
- Don't make the mark loud, neon, or high-contrast for shock value — that fights the warm/quiet personality directly (Q8).
- Don't frame the voice library as the headline feature. Cloning your own voice is the hook; picking another voice from Fish Audio's discovery page is the secondary option (Q1, Q3).
