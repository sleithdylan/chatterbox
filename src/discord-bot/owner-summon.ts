import type { DiscordGuildConfig } from "../env";

export interface SummonMatch {
  guildId: string;
  guildName: string;
  channelId: string;
}

/**
 * Scans `guilds` in order for the one the owner currently has a voice state in
 * (via `lookupChannelId`, which returns the owner's channelId in that guild, or
 * undefined if they're not in a voice channel there). At most one guild can match,
 * since a Discord user can only be voice-connected in one guild at a time, so the
 * scan short-circuits on the first match. Calls `onNotFound` for every guild
 * checked before a match (or every guild, if there's no match at all).
 */
export function findOwnerVoiceChannel(
  guilds: readonly DiscordGuildConfig[],
  lookupChannelId: (guildId: string) => string | undefined,
  onNotFound: (guild: DiscordGuildConfig) => void,
): SummonMatch | undefined {
  for (const guild of guilds) {
    const channelId = lookupChannelId(guild.guildId);
    if (channelId !== undefined) {
      return { guildId: guild.guildId, guildName: guild.name, channelId };
    }
    onNotFound(guild);
  }

  return undefined;
}
