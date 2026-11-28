import { decode, encode } from '@msgpack/msgpack';
import WebSocket from 'ws';
import type { Env } from '../env';
import type { SttAdapter, SttStream, SttTranscript } from './types';

const FISH_STT_REALTIME_URL = 'wss://api.fish.audio/v1/asr/realtime';
const FISH_STT_MODEL = 'transcribe-stream-1';

/** Discord's decoded PCM is 48kHz mono — a rate Fish Audio's realtime ASR accepts as-is. */
const PCM_SAMPLE_RATE = 48_000;

export interface MinimalSocket {
  on(event: 'open', listener: () => void): unknown;
  on(event: 'message', listener: (data: Uint8Array) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  send(data: Uint8Array): void;
  close(): void;
}

export interface FishSttAdapterDeps {
  createSocket: (url: string, apiKey: string) => MinimalSocket;
  onError?: (error: Error) => void;
}

export function defaultCreateSocket(url: string, apiKey: string): MinimalSocket {
  return new WebSocket(url, {
    headers: { Authorization: `Bearer ${apiKey}`, model: FISH_STT_MODEL },
  }) as unknown as MinimalSocket;
}

interface FishServerMessage {
  type: string;
  text?: string;
  user_turn?: boolean;
}

function buildConfigMessage(): Uint8Array {
  return encode({
    type: 'config',
    audio: { format: 'pcm_s16le', sample_rate: PCM_SAMPLE_RATE, channels: 1 },
    turn_detection: { mode: 'auto' },
    results: { drafts: false, ignore_timestamps: true },
    protocol_version: 1,
  });
}

function buildAudioMessage(chunk: Buffer): Uint8Array {
  return encode({ type: 'audio', data: chunk });
}

/** Fish's realtime ASR prefixes committed text with diarization tags like `<|speaker:0|>` — strip them before wake-word matching ever sees the text. */
function stripSpeakerTags(text: string): string {
  return text.replace(/<\|[^|]*\|>/g, '').trim();
}

/**
 * Fish Audio's dedicated realtime ASR WebSocket (`transcribe-stream-1`). One
 * stream per actively-speaking Discord user, matching ticket 06. The wire
 * format is MessagePack binary frames, not JSON/text. Audio must not be sent
 * until `session_started` comes back — anything sent earlier is buffered.
 */
export function createFishSttAdapter(
  env: Env,
  deps: FishSttAdapterDeps = { createSocket: defaultCreateSocket },
): SttAdapter {
  return {
    openStream(_speaker: string, onTranscript: (transcript: SttTranscript) => void): SttStream {
      const socket = deps.createSocket(FISH_STT_REALTIME_URL, env.FISH_API_KEY);
      const pendingAudio: Buffer[] = [];
      let sessionStarted = false;

      socket.on('open', () => {
        socket.send(buildConfigMessage());
      });

      socket.on('message', (data) => {
        const message = decode(data) as FishServerMessage;

        if (message.type === 'session_started') {
          sessionStarted = true;
          for (const chunk of pendingAudio.splice(0)) {
            socket.send(buildAudioMessage(chunk));
          }
          return;
        }

        if (message.type === 'committed' && message.user_turn !== false && message.text) {
          onTranscript({ text: stripSpeakerTags(message.text) });
        }
      });

      socket.on('error', (error) => {
        deps.onError?.(error);
      });

      return {
        sendAudio(chunk: Buffer): void {
          if (sessionStarted) {
            socket.send(buildAudioMessage(chunk));
          } else {
            pendingAudio.push(chunk);
          }
        },
        close(): void {
          socket.send(encode({ type: 'audio_done' }));
          socket.close();
        },
      };
    },
  };
}
