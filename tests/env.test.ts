import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/env";

const OWNER_FISH_VOICE_ID = "owner-fish-voice-id-fixture";

const validVoiceBotEnv = {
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
};

describe("loadEnv voice-bot config", () => {
  it("parses a valid voice-bot config", () => {
    const env = loadEnv(validVoiceBotEnv);

    expect(env).toMatchObject({
      DISCORD_BOT_TOKEN: "discord-bot-token",
      DISCORD_CLIENT_ID: "discord-client-id",
      DISCORD_GUILDS: [{ name: "My Server", guildId: "discord-guild-id" }],
      OWNER_DISCORD_USER_ID: "owner-discord-user-id",
      ANTHROPIC_API_KEY: "sk-ant-test",
      FISH_API_KEY: "sk-fish-test",
      FISH_VOICE_ID: "fish-voice-id",
      IS_OWNER_VOICE: false,
      OWNER_VOICE_SPEED: 1,
    });
  });

  it("parses multiple guilds from DISCORD_GUILDS", () => {
    const env = loadEnv({
      ...validVoiceBotEnv,
      DISCORD_GUILDS: JSON.stringify([
        { name: "My Server", guildId: "111" },
        { name: "Test Server", guildId: "222" },
      ]),
    });

    expect(env.DISCORD_GUILDS).toEqual([
      { name: "My Server", guildId: "111" },
      { name: "Test Server", guildId: "222" },
    ]);
  });

  it("throws when DISCORD_GUILDS is not valid JSON", () => {
    expect(() => loadEnv({ ...validVoiceBotEnv, DISCORD_GUILDS: "not json" })).toThrowError(/DISCORD_GUILDS/);
  });

  it("throws when DISCORD_GUILDS is an empty array", () => {
    expect(() => loadEnv({ ...validVoiceBotEnv, DISCORD_GUILDS: "[]" })).toThrowError(/DISCORD_GUILDS/);
  });

  it("throws when a DISCORD_GUILDS entry is missing guildId", () => {
    expect(() =>
      loadEnv({ ...validVoiceBotEnv, DISCORD_GUILDS: JSON.stringify([{ name: "My Server" }]) }),
    ).toThrowError(/DISCORD_GUILDS/);
  });

  it("derives IS_OWNER_VOICE=true and OWNER_VOICE_SPEED=1.25 when FISH_VOICE_ID matches OWNER_FISH_VOICE_ID", () => {
    const env = loadEnv({ ...validVoiceBotEnv, FISH_VOICE_ID: OWNER_FISH_VOICE_ID, OWNER_FISH_VOICE_ID });

    expect(env.IS_OWNER_VOICE).toBe(true);
    expect(env.OWNER_VOICE_SPEED).toBe(1.25);
  });

  it("derives IS_OWNER_VOICE=false and OWNER_VOICE_SPEED=1 for any other FISH_VOICE_ID", () => {
    const env = loadEnv({ ...validVoiceBotEnv, FISH_VOICE_ID: "some-other-voice-id", OWNER_FISH_VOICE_ID });

    expect(env.IS_OWNER_VOICE).toBe(false);
    expect(env.OWNER_VOICE_SPEED).toBe(1);
  });

  it("derives IS_OWNER_VOICE=false when OWNER_FISH_VOICE_ID is left unset", () => {
    const env = loadEnv(validVoiceBotEnv);

    expect(env.IS_OWNER_VOICE).toBe(false);
    expect(env.OWNER_VOICE_SPEED).toBe(1);
  });

  it("throws an aggregated error naming every missing/invalid field", () => {
    expect(() => loadEnv({ NODE_ENV: "test", PORT: "3000", APP_NAME: "Test API" })).toThrowError(
      /DISCORD_BOT_TOKEN.*DISCORD_CLIENT_ID.*DISCORD_GUILDS.*OWNER_DISCORD_USER_ID.*ANTHROPIC_API_KEY.*FISH_API_KEY.*FISH_VOICE_ID/s,
    );
  });
});
