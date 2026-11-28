import type { DiscordGuildConfig } from "../env";

/** True when guildId (the guild an interaction was sent from) is one of the bot's configured guilds. */
export function isKnownGuild(guildId: string | null, guilds: readonly DiscordGuildConfig[]): boolean {
  return guildId !== null && guilds.some((guild) => guild.guildId === guildId);
}
