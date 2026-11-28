import { describe, expect, it, vi } from "vitest";
import type { DiscordGuildConfig } from "../env";
import { findOwnerVoiceChannel } from "./owner-summon";

const GUILD_A: DiscordGuildConfig = { name: "Guild A", guildId: "a1" };
const GUILD_B: DiscordGuildConfig = { name: "Guild B", guildId: "b1" };
const GUILD_C: DiscordGuildConfig = { name: "Guild C", guildId: "c1" };

describe("findOwnerVoiceChannel", () => {
  it("returns undefined and never calls onNotFound for an empty guild list", () => {
    const onNotFound = vi.fn();

    const result = findOwnerVoiceChannel([], vi.fn(), onNotFound);

    expect(result).toBeUndefined();
    expect(onNotFound).not.toHaveBeenCalled();
  });

  it("returns undefined and calls onNotFound once per guild, in order, when the owner isn't found anywhere", () => {
    const onNotFound = vi.fn();
    const lookupChannelId = vi.fn(() => undefined);

    const result = findOwnerVoiceChannel([GUILD_A, GUILD_B, GUILD_C], lookupChannelId, onNotFound);

    expect(result).toBeUndefined();
    expect(onNotFound.mock.calls).toEqual([[GUILD_A], [GUILD_B], [GUILD_C]]);
  });

  it("returns a match from the first guild checked without calling onNotFound for it", () => {
    const onNotFound = vi.fn();
    const lookupChannelId = vi.fn((guildId: string) => (guildId === GUILD_A.guildId ? "channel-1" : undefined));

    const result = findOwnerVoiceChannel([GUILD_A, GUILD_B, GUILD_C], lookupChannelId, onNotFound);

    expect(result).toEqual({ guildId: "a1", guildName: "Guild A", channelId: "channel-1" });
    expect(onNotFound).not.toHaveBeenCalled();
  });

  it("short-circuits on a later guild: calls onNotFound only for guilds checked before the match", () => {
    const onNotFound = vi.fn();
    const lookupChannelId = vi.fn((guildId: string) => (guildId === GUILD_B.guildId ? "channel-2" : undefined));

    const result = findOwnerVoiceChannel([GUILD_A, GUILD_B, GUILD_C], lookupChannelId, onNotFound);

    expect(result).toEqual({ guildId: "b1", guildName: "Guild B", channelId: "channel-2" });
    expect(onNotFound.mock.calls).toEqual([[GUILD_A]]);
    expect(lookupChannelId).not.toHaveBeenCalledWith(GUILD_C.guildId);
  });

  it("reports the guild config's name field, not its guildId, in the match", () => {
    const lookupChannelId = vi.fn(() => "some-channel");

    const result = findOwnerVoiceChannel([GUILD_A], lookupChannelId, vi.fn());

    expect(result?.guildName).toBe("Guild A");
  });
});
