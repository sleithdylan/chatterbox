import { describe, expect, it } from "vitest";
import { isKnownGuild } from "./guild-guard";

const guilds = [
  { name: "My Server", guildId: "111" },
  { name: "Test Server", guildId: "222" },
];

describe("isKnownGuild", () => {
  it("returns true when the guild ID is in the configured list", () => {
    expect(isKnownGuild("111", guilds)).toBe(true);
    expect(isKnownGuild("222", guilds)).toBe(true);
  });

  it("returns false when the guild ID is not in the configured list", () => {
    expect(isKnownGuild("333", guilds)).toBe(false);
  });

  it("returns false when the interaction has no guild ID", () => {
    expect(isKnownGuild(null, guilds)).toBe(false);
  });
});
