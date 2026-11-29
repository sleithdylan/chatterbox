import type { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../env";
import { createFishTtsAdapter, FishInsufficientCreditsError } from "./fish-tts-adapter";

const env = {
  FISH_API_KEY: "fish-api-key",
  FISH_VOICE_ID: "fish-voice-id",
  IS_OWNER_VOICE: false,
  OWNER_VOICE_SPEED: 1.15,
  TTS_STREAM_PLAYBACK: false,
} as Env;

/** A fetch Response fake backed by `bytes`, servable either as a stream (`body`) or buffered (`arrayBuffer()`). */
function fakeResponse(bytes: Uint8Array): { ok: true; body: ReadableStream<Uint8Array>; arrayBuffer: () => Promise<ArrayBuffer> } {
  return {
    ok: true,
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }),
    arrayBuffer: async () => bytes.buffer as ArrayBuffer,
  };
}

async function drain(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk as Buffer));
  }
  return Buffer.concat(chunks);
}

describe("createFishTtsAdapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls the plain TTS endpoint with FISH_VOICE_ID as reference_id and latency: normal", async () => {
    const audioBytes = new Uint8Array([1, 2, 3]);
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(audioBytes));
    vi.stubGlobal("fetch", fetchMock);

    const adapter = createFishTtsAdapter(env);
    const result = await adapter.synthesize("hello there");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.fish.audio/v1/tts");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ Authorization: "Bearer fish-api-key" });
    expect(JSON.parse(init.body as string)).toEqual({
      text: "hello there",
      reference_id: "fish-voice-id",
      model: "s2.1-pro",
      format: "wav",
      sample_rate: 44100,
      latency: "normal",
    });
    expect(await drain(result)).toEqual(Buffer.from(audioBytes));
  });

  it("buffers the full response before returning it when TTS_STREAM_PLAYBACK is false", async () => {
    const audioBytes = new Uint8Array([9, 8, 7]);
    const response = fakeResponse(audioBytes);
    const arrayBufferSpy = vi.spyOn(response, "arrayBuffer");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));

    const adapter = createFishTtsAdapter({ ...env, TTS_STREAM_PLAYBACK: false } as Env);
    const result = await adapter.synthesize("hello there");

    expect(arrayBufferSpy).toHaveBeenCalledTimes(1);
    expect(await drain(result)).toEqual(Buffer.from(audioBytes));
  });

  it("streams the response live without buffering when TTS_STREAM_PLAYBACK is true", async () => {
    const audioBytes = new Uint8Array([9, 8, 7]);
    const response = fakeResponse(audioBytes);
    const arrayBufferSpy = vi.spyOn(response, "arrayBuffer");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));

    const adapter = createFishTtsAdapter({ ...env, TTS_STREAM_PLAYBACK: true } as Env);
    const result = await adapter.synthesize("hello there");

    expect(arrayBufferSpy).not.toHaveBeenCalled();
    expect(await drain(result)).toEqual(Buffer.from(audioBytes));
  });

  it("throws when the TTS endpoint responds with a non-OK status, including the response body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500, text: async () => "something went wrong" }),
    );

    const adapter = createFishTtsAdapter(env);

    await expect(adapter.synthesize("hello there")).rejects.toThrow("500: something went wrong");
  });

  it("throws FishInsufficientCreditsError (not a generic Error) when the TTS endpoint responds with 402", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 402, text: async () => "insufficient credits" }),
    );

    const adapter = createFishTtsAdapter(env);

    await expect(adapter.synthesize("hello there")).rejects.toThrow(FishInsufficientCreditsError);
  });

  it("still reports the status when the error response body can't be read", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => {
          throw new Error("stream already consumed");
        },
      }),
    );

    const adapter = createFishTtsAdapter(env);

    await expect(adapter.synthesize("hello there")).rejects.toThrow("500");
  });

  it("throws when the TTS endpoint responds ok with no body to stream", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, body: null }));

    const adapter = createFishTtsAdapter(env);

    await expect(adapter.synthesize("hello there")).rejects.toThrow("no body");
  });

  it("sends prosody.speed (OWNER_VOICE_SPEED) when IS_OWNER_VOICE is true", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(new Uint8Array()));
    vi.stubGlobal("fetch", fetchMock);

    const adapter = createFishTtsAdapter({ ...env, IS_OWNER_VOICE: true, OWNER_VOICE_SPEED: 1.15 } as Env);
    await adapter.synthesize("hello there");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      text: "hello there",
      reference_id: "fish-voice-id",
      model: "s2.1-pro",
      format: "wav",
      sample_rate: 44100,
      latency: "normal",
      prosody: { speed: 1.15 },
    });
  });

  it("omits prosody entirely when IS_OWNER_VOICE is false, leaving other voices at Fish's default speed", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(new Uint8Array()));
    vi.stubGlobal("fetch", fetchMock);

    const adapter = createFishTtsAdapter({ ...env, IS_OWNER_VOICE: false } as Env);
    await adapter.synthesize("hello there");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).not.toHaveProperty("prosody");
  });
});
