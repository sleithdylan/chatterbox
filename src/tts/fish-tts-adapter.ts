import { Readable } from "node:stream";
import type { Env } from "../env";

const FISH_TTS_ENDPOINT = "https://api.fish.audio/v1/tts";

export interface TtsAdapter {
  /** Returns a Readable of the audio, live-streamed or fully buffered first, per `TTS_STREAM_PLAYBACK` (see ADR-0005). */
  synthesize(text: string): Promise<Readable>;
}

/** Thrown instead of a plain Error when Fish Audio responds 402, the account has run out of API credit. */
export class FishInsufficientCreditsError extends Error {
  constructor(body: string) {
    super(`Fish Audio TTS request failed with status 402 (insufficient credits): ${body}`);
    this.name = "FishInsufficientCreditsError";
  }
}

/**
 * Calls Fish Audio's plain TTS endpoint, passing `FISH_VOICE_ID` as
 * `reference_id`. When `IS_OWNER_VOICE` is true, also sends
 * `prosody.speed` (`OWNER_VOICE_SPEED`) to speak faster than Fish's
 * default, deliberately not applied to any other configured voice.
 *
 * `latency: "normal"` trades a bit of time-to-first-byte for audio quality.
 * See ADR-0005, which flagged this as the thing to revisit if the faster
 * `"balanced"` mode ever sounded worse than it reads, which is exactly what
 * happened. `TTS_STREAM_PLAYBACK` (default false) controls whether the
 * response is handed to the caller as a live stream (lower latency, started
 * as an experiment) or fully buffered first (the proven-good quality,
 * default until the streaming path's audio quality is confirmed fine).
 *
 * `model: "s2.1-pro"`, `format: "wav"`, and `sample_rate: 44100` are sent
 * explicitly. See ADR-0008. Without them, Fish's undocumented HTTP default
 * likely returned compressed, 44.1kHz audio that `@discordjs/voice` then
 * re-encoded again into 48kHz Opus for Discord; asking Fish for
 * uncompressed WAV removes that redundant lossy round-trip (`@discordjs/voice`
 * still resamples 44.1kHz to Discord's 48kHz, but resampling an
 * already-uncompressed signal once is a much smaller loss than decoding a
 * lossy MP3 and re-encoding it). 44100, not 48000, because Fish's REST
 * endpoint only accepts 8000/16000/24000/32000/44100 for `wav`; 48000
 * returns an HTTP 400. WAV (not raw PCM) keeps a header describing channel
 * count/bit depth, so `createAudioResource`'s FFmpeg auto-detection (no
 * explicit `inputType` is set anywhere this is consumed) can still probe it
 * correctly without guessing at Fish's raw PCM layout.
 */
export function createFishTtsAdapter(env: Env): TtsAdapter {
  return {
    async synthesize(text: string): Promise<Readable> {
      const response = await fetch(FISH_TTS_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.FISH_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          reference_id: env.FISH_VOICE_ID,
          model: "s2.1-pro",
          format: "wav",
          sample_rate: 44100,
          latency: "normal",
          ...(env.IS_OWNER_VOICE ? { prosody: { speed: env.OWNER_VOICE_SPEED } } : {}),
        }),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "<unreadable response body>");
        if (response.status === 402) {
          throw new FishInsufficientCreditsError(body);
        }
        throw new Error(`Fish Audio TTS request failed with status ${response.status}: ${body}`);
      }

      if (!response.body) {
        throw new Error("Fish Audio TTS response had no body to stream.");
      }

      const bodyStream = response.body as import("node:stream/web").ReadableStream<Uint8Array>;

      if (env.TTS_STREAM_PLAYBACK) {
        return Readable.fromWeb(bodyStream);
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      return Readable.from(buffer);
    },
  };
}
