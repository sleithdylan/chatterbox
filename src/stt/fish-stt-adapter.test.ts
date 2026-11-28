import { decode, encode } from "@msgpack/msgpack";
import { describe, expect, it, vi } from "vitest";
import type { Env } from "../env";
import { createFishSttAdapter, type FishSttAdapterDeps, type MinimalSocket } from "./fish-stt-adapter";

const env = { FISH_API_KEY: "fish-api-key" } as Env;

interface FakeSocket extends MinimalSocket {
  triggerOpen(): void;
  triggerMessage(message: unknown): void;
  triggerError(error: Error): void;
  sent: unknown[];
}

function createFakeSocket(): FakeSocket {
  let openListener: (() => void) | undefined;
  let messageListener: ((data: Uint8Array) => void) | undefined;
  let errorListener: ((error: Error) => void) | undefined;
  const sent: unknown[] = [];

  return {
    sent,
    on(event, listener) {
      if (event === "open") openListener = listener as () => void;
      if (event === "message") messageListener = listener as (data: Uint8Array) => void;
      if (event === "error") errorListener = listener as (error: Error) => void;
      return this;
    },
    send(data: Uint8Array) {
      sent.push(decode(data));
    },
    close: vi.fn(),
    triggerOpen() {
      openListener?.();
    },
    triggerMessage(message: unknown) {
      messageListener?.(encode(message));
    },
    triggerError(error: Error) {
      errorListener?.(error);
    },
  };
}

function createAdapterWithFakeSocket(): { adapter: ReturnType<typeof createFishSttAdapter>; socket: FakeSocket } {
  const socket = createFakeSocket();
  const createSocket = vi.fn().mockReturnValue(socket);
  const deps: FishSttAdapterDeps = { createSocket };
  const adapter = createFishSttAdapter(env, deps);
  return { adapter, socket };
}

describe("createFishSttAdapter", () => {
  it("sends a pcm_s16le config message once the socket opens", () => {
    const { adapter, socket } = createAdapterWithFakeSocket();

    adapter.openStream("alice", vi.fn());
    socket.triggerOpen();

    expect(socket.sent).toEqual([
      {
        type: "config",
        audio: { format: "pcm_s16le", sample_rate: 48_000, channels: 1 },
        turn_detection: { mode: "auto" },
        results: { drafts: false, ignore_timestamps: true },
        protocol_version: 1,
      },
    ]);
  });

  it("authenticates via the Authorization header and the realtime model, never a query param", () => {
    const createSocket = vi.fn().mockReturnValue(createFakeSocket());
    const adapter = createFishSttAdapter(env, { createSocket });

    adapter.openStream("alice", vi.fn());

    expect(createSocket).toHaveBeenCalledWith("wss://api.fish.audio/v1/asr/realtime", "fish-api-key");
  });

  it("buffers audio sent before session_started and flushes it once the session starts", () => {
    const { adapter, socket } = createAdapterWithFakeSocket();
    const stream = adapter.openStream("alice", vi.fn());
    socket.triggerOpen();

    const chunk = Buffer.from([1, 2, 3]);
    stream.sendAudio(chunk);
    expect(socket.sent).toHaveLength(1); // only the config message so far

    socket.triggerMessage({ type: "session_started" });

    expect(socket.sent).toEqual([
      expect.objectContaining({ type: "config" }),
      { type: "audio", data: Uint8Array.from(chunk) },
    ]);
  });

  it("sends audio immediately once the session has already started", () => {
    const { adapter, socket } = createAdapterWithFakeSocket();
    const stream = adapter.openStream("alice", vi.fn());
    socket.triggerOpen();
    socket.triggerMessage({ type: "session_started" });

    const chunk = Buffer.from([9, 9]);
    stream.sendAudio(chunk);

    expect(socket.sent).toEqual([
      expect.objectContaining({ type: "config" }),
      { type: "audio", data: Uint8Array.from(chunk) },
    ]);
  });

  it("invokes onTranscript with the committed text for a user turn", () => {
    const { adapter, socket } = createAdapterWithFakeSocket();
    const onTranscript = vi.fn();
    adapter.openStream("alice", onTranscript);

    socket.triggerMessage({ type: "committed", text: "Echo tell me a joke", user_turn: true });

    expect(onTranscript).toHaveBeenCalledWith({ text: "Echo tell me a joke" });
  });

  it("treats a committed message with no user_turn field as a user turn", () => {
    const { adapter, socket } = createAdapterWithFakeSocket();
    const onTranscript = vi.fn();
    adapter.openStream("alice", onTranscript);

    socket.triggerMessage({ type: "committed", text: "Echo what time is it" });

    expect(onTranscript).toHaveBeenCalledWith({ text: "Echo what time is it" });
  });

  it("ignores a committed message explicitly marked as not a user turn", () => {
    const { adapter, socket } = createAdapterWithFakeSocket();
    const onTranscript = vi.fn();
    adapter.openStream("alice", onTranscript);

    socket.triggerMessage({ type: "committed", text: "background noise", user_turn: false });

    expect(onTranscript).not.toHaveBeenCalled();
  });

  it("ignores non-committed message types", () => {
    const { adapter, socket } = createAdapterWithFakeSocket();
    const onTranscript = vi.fn();
    adapter.openStream("alice", onTranscript);

    socket.triggerMessage({ type: "draft", text: "partial" });

    expect(onTranscript).not.toHaveBeenCalled();
  });

  it("forwards socket errors to the onError hook", () => {
    const socket = createFakeSocket();
    const createSocket = vi.fn().mockReturnValue(socket);
    const onError = vi.fn();
    const adapter = createFishSttAdapter(env, { createSocket, onError });

    adapter.openStream("alice", vi.fn());
    const error = new Error("boom");
    socket.triggerError(error);

    expect(onError).toHaveBeenCalledWith(error);
  });

  it("sends audio_done then closes the socket on close", () => {
    const { adapter, socket } = createAdapterWithFakeSocket();
    const stream = adapter.openStream("alice", vi.fn());

    stream.close();

    expect(socket.sent).toContainEqual({ type: "audio_done" });
    expect(socket.close).toHaveBeenCalled();
  });
});
