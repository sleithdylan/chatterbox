import { EndBehaviorType, type VoiceReceiver } from "@discordjs/voice";
import prism from "prism-media";
import { logger } from "../logger";
import type { SttAdapter } from "../stt/types";

const log = logger.child({ module: "speech-capture" });

/** How long a user must be silent before Discord's receiver ends their audio stream. */
const SILENCE_DURATION_MS = 1_000;
/** Discord always encodes received Opus as stereo, even from a mono mic. Decode as stereo, then downmix. */
const DISCORD_PCM_SAMPLE_RATE = 48_000;
const DISCORD_OPUS_CHANNELS = 2;

/** Downmixes interleaved 16-bit stereo PCM to mono for Fish Audio's realtime ASR (`audio.channels: 1`). */
export function stereoToMonoPcm16(stereo: Buffer): Buffer {
  const sampleCount = Math.floor(stereo.length / 4);
  const mono = Buffer.alloc(sampleCount * 2);

  for (let i = 0; i < sampleCount; i++) {
    const left = stereo.readInt16LE(i * 4);
    const right = stereo.readInt16LE(i * 4 + 2);
    mono.writeInt16LE((left + right) >> 1, i * 2);
  }

  return mono;
}

export interface SpeechCaptureDeps {
  receiver: VoiceReceiver;
  stt: SttAdapter;
  resolveSpeaker: (userId: string) => string;
  /** True when `userId` belongs to a Discord bot account, their audio is never transcribed. */
  isBot: (userId: string) => boolean;
  onTranscript: (speaker: string, text: string) => void;
  onError: (error: Error) => void;
  /** Whether the given Discord user has consented to voice capture. A non-consenting user is never subscribed to. */
  hasConsented: (userId: string) => boolean;
}

/**
 * Opens one Fish Audio STT stream per actively-speaking Discord user,
 * decoding their per-user Opus audio to PCM as it arrives. Real Discord
 * voice I/O isn't exercised by the automated test suite (see
 * docs/TESTING.md). This is covered by ticket 06's manual verification
 * step instead. Returns a function that detaches the capture.
 */
export function wireSpeechCapture(deps: SpeechCaptureDeps): () => void {
  const activeStreams = new Map<string, () => void>();

  const onSpeakingStart = (userId: string): void => {
    if (activeStreams.has(userId) || deps.isBot(userId) || !deps.hasConsented(userId)) {
      return;
    }

    const speaker = deps.resolveSpeaker(userId);
    const opusStream = deps.receiver.subscribe(userId, {
      end: { behavior: EndBehaviorType.AfterSilence, duration: SILENCE_DURATION_MS },
    });
    const decoder = new prism.opus.Decoder({
      rate: DISCORD_PCM_SAMPLE_RATE,
      channels: DISCORD_OPUS_CHANNELS,
      frameSize: 960,
    });
    const sttStream = deps.stt.openStream(speaker, (transcript) => {
      // Diagnostic logging for wake-word matching against live Fish ASR output. Logs
      // only the text's length, not its content — debug-level output isn't covered
      // by TRANSCRIPT_RETENTION_DAYS or /consent forget, so the transcript itself
      // must never land here.
      log.debug(`transcript from ${speaker} (${transcript.text.length} chars)`);
      if (transcript.text.trim().length > 0) {
        deps.onTranscript(speaker, transcript.text);
      }
    });

    const cleanup = (): void => {
      activeStreams.delete(userId);
      sttStream.close();
    };

    opusStream.on("error", deps.onError);
    decoder.on("error", deps.onError);
    decoder.on("data", (chunk: Buffer) => {
      sttStream.sendAudio(stereoToMonoPcm16(chunk));
    });
    opusStream.once("end", cleanup);
    opusStream.once("close", cleanup);
    opusStream.pipe(decoder);

    activeStreams.set(userId, cleanup);
  };

  deps.receiver.speaking.on("start", onSpeakingStart);

  return () => {
    deps.receiver.speaking.off("start", onSpeakingStart);
    for (const cleanup of activeStreams.values()) {
      cleanup();
    }
    activeStreams.clear();
  };
}
