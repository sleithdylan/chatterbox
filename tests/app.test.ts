import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { loadEnv } from "../src/env";

const app = createApp(
  loadEnv({
    NODE_ENV: "test",
    PORT: "3000",
    APP_NAME: "Test API",
    DISCORD_BOT_TOKEN: "discord-bot-token",
    DISCORD_CLIENT_ID: "discord-client-id",
    DISCORD_GUILDS: JSON.stringify([{ name: "My Server", guildId: "discord-guild-id" }]),
    OWNER_DISCORD_USER_ID: "owner-discord-user-id",
    ANTHROPIC_API_KEY: "sk-ant-test",
    FISH_API_KEY: "sk-fish-test",
    FISH_VOICE_ID: "fish-voice-id",
  }),
);

describe("Hono starter", () => {
  it("returns welcome JSON on GET /", async () => {
    const res = await app.request("/");
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      message: "Hello from Hono!",
    });
  });

  it("returns health on GET /health", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ status: "ok" });
  });

  it("validates POST /echo body", async () => {
    const bad = await app.request("/echo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "" }),
    });
    expect(bad.status).toBe(400);

    const ok = await app.request("/echo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "ping" }),
    });
    expect(ok.status).toBe(200);
    await expect(ok.json()).resolves.toEqual({ echo: "ping" });
  });
});
