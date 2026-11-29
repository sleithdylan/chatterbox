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

  it("derives IS_OWNER_VOICE=true when FISH_VOICE_ID matches OWNER_FISH_VOICE_ID", () => {
    const env = loadEnv({ ...validVoiceBotEnv, FISH_VOICE_ID: OWNER_FISH_VOICE_ID, OWNER_FISH_VOICE_ID });

    expect(env.IS_OWNER_VOICE).toBe(true);
  });

  it("derives IS_OWNER_VOICE=false for any other FISH_VOICE_ID", () => {
    const env = loadEnv({ ...validVoiceBotEnv, FISH_VOICE_ID: "some-other-voice-id", OWNER_FISH_VOICE_ID });

    expect(env.IS_OWNER_VOICE).toBe(false);
  });

  it("derives IS_OWNER_VOICE=false when OWNER_FISH_VOICE_ID is left unset", () => {
    const env = loadEnv(validVoiceBotEnv);

    expect(env.IS_OWNER_VOICE).toBe(false);
  });

  it("defaults REPLY_LANGUAGE to Auto", () => {
    const env = loadEnv(validVoiceBotEnv);

    expect(env.REPLY_LANGUAGE).toBe("Auto");
  });

  it("defaults OWNER_VOICE_SPEED to 1", () => {
    const env = loadEnv(validVoiceBotEnv);

    expect(env.OWNER_VOICE_SPEED).toBe(1);
  });

  it("reads OWNER_VOICE_SPEED from the env when set", () => {
    const env = loadEnv({ ...validVoiceBotEnv, OWNER_VOICE_SPEED: "1.5" });

    expect(env.OWNER_VOICE_SPEED).toBe(1.5);
  });

  it("throws when OWNER_VOICE_SPEED is outside Fish's 0.5-2.0 range", () => {
    expect(() => loadEnv({ ...validVoiceBotEnv, OWNER_VOICE_SPEED: "3" })).toThrowError(/OWNER_VOICE_SPEED/);
  });

  it("defaults PERSONA to normal", () => {
    const env = loadEnv(validVoiceBotEnv);

    expect(env.PERSONA).toBe("normal");
  });

  it("reads PERSONA from the env when set", () => {
    const env = loadEnv({ ...validVoiceBotEnv, PERSONA: "gamer-slang" });

    expect(env.PERSONA).toBe("gamer-slang");
  });

  it("throws when PERSONA is not a known persona id", () => {
    expect(() => loadEnv({ ...validVoiceBotEnv, PERSONA: "pirate" })).toThrowError(/PERSONA/);
  });

  it("throws an aggregated error naming every missing/invalid field", () => {
    expect(() => loadEnv({ NODE_ENV: "test", PORT: "3000", APP_NAME: "Test API" })).toThrowError(
      /DISCORD_BOT_TOKEN.*DISCORD_CLIENT_ID.*DISCORD_GUILDS.*OWNER_DISCORD_USER_ID.*ANTHROPIC_API_KEY.*FISH_API_KEY.*FISH_VOICE_ID/s,
    );
  });
});
