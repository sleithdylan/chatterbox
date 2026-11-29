import { REST, Routes, SlashCommandBuilder } from "discord.js";
import { loadPersonaData } from "../claude-reply/persona-data-loader";
import type { Env } from "../env";
import { AUTO_REPLY_LANGUAGE, LANGUAGE_CHOICES } from "../languages";

export const JOIN_COMMAND_NAME = "join";
export const SUMMON_COMMAND_NAME = "summon";
export const LEAVE_COMMAND_NAME = "leave";
export const SAY_COMMAND_NAME = "say";
export const STATUS_COMMAND_NAME = "status";
export const PAUSE_COMMAND_NAME = "pause";
export const RESUME_COMMAND_NAME = "resume";
export const RESET_COMMAND_NAME = "reset";
export const LANGUAGE_COMMAND_NAME = "language";
export const CONSENT_COMMAND_NAME = "consent";
export const JOIN_CHANNEL_ID_OPTION = "channel-id";
export const SAY_TEXT_OPTION = "text";
export const LANGUAGE_OPTION = "language";
export const CONSENT_GRANT_SUBCOMMAND = "grant";
export const CONSENT_REVOKE_SUBCOMMAND = "revoke";
export const CONSENT_FORGET_SUBCOMMAND = "forget";

/** Built with the bot's own name so slash command descriptions read naturally regardless of persona-data.ts's `botName`. */
export function buildCommandDefinitions(botName: string) {
  return [
    new SlashCommandBuilder()
      .setName(JOIN_COMMAND_NAME)
      .setDescription("Connect the bot to a voice channel")
      .addStringOption((option) =>
        option.setName(JOIN_CHANNEL_ID_OPTION).setDescription("The voice channel ID to join").setRequired(true),
      ),
    new SlashCommandBuilder()
      .setName(SUMMON_COMMAND_NAME)
      .setDescription("Join the voice channel the bot owner is currently in, across all configured servers"),
    new SlashCommandBuilder().setName(LEAVE_COMMAND_NAME).setDescription("Disconnect the bot from its voice channel"),
    new SlashCommandBuilder()
      .setName(SAY_COMMAND_NAME)
      .setDescription("Speak text in the cloned voice, bypassing wake-word/LLM. Expression tags like [laughing] work too")
      .addStringOption((option) =>
        option.setName(SAY_TEXT_OPTION).setDescription("The text to speak").setRequired(true),
      ),
    new SlashCommandBuilder()
      .setName(STATUS_COMMAND_NAME)
      .setDescription("Report the bot's current voice channel, queued triggers, and session uptime"),
    new SlashCommandBuilder()
      .setName(PAUSE_COMMAND_NAME)
      .setDescription("Stop the bot from acting on wake-word triggers, without disconnecting or clearing memory"),
    new SlashCommandBuilder()
      .setName(RESUME_COMMAND_NAME)
      .setDescription("Re-enable wake-word listening, picking back up with memory intact"),
    new SlashCommandBuilder()
      .setName(RESET_COMMAND_NAME)
      .setDescription("Clear the rolling conversation memory immediately, without leaving the channel"),
    new SlashCommandBuilder()
      .setName(LANGUAGE_COMMAND_NAME)
      .setDescription(`Change the language ${botName} replies in for the current run`)
      .addStringOption((option) =>
        option
          .setName(LANGUAGE_OPTION)
          .setDescription(`The language ${botName} should reply in`)
          .setRequired(true)
          .addChoices(
            { name: `${AUTO_REPLY_LANGUAGE} (match the speaker)`, value: AUTO_REPLY_LANGUAGE },
            ...LANGUAGE_CHOICES.map((language) => ({ name: language, value: language })),
          ),
      ),
    new SlashCommandBuilder()
      .setName(CONSENT_COMMAND_NAME)
      .setDescription(`Control whether ${botName} may capture and transcribe your voice`)
      .addSubcommand((subcommand) =>
        subcommand
          .setName(CONSENT_GRANT_SUBCOMMAND)
          .setDescription(`Allow ${botName} to capture and transcribe your voice`),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName(CONSENT_REVOKE_SUBCOMMAND)
          .setDescription(`Stop ${botName} from capturing and transcribing your voice`),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName(CONSENT_FORGET_SUBCOMMAND)
          .setDescription(`Stop ${botName} from capturing your voice and delete your past transcript lines`),
      ),
  ];
}

/** Guild-scoped registration propagates instantly, unlike global commands. Registers to every guild in DISCORD_GUILDS. */
export async function registerGuildCommands(env: Env): Promise<void> {
  const rest = new REST().setToken(env.DISCORD_BOT_TOKEN);
  const commandDefinitions = buildCommandDefinitions(loadPersonaData().botName);
  const body = commandDefinitions.map((command) => command.toJSON());

  await Promise.all(
    env.DISCORD_GUILDS.map((guild) =>
      rest.put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, guild.guildId), { body }),
    ),
  );
}
