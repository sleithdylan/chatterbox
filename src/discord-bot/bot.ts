import { AudioPlayer, createAudioResource, joinVoiceChannel, type VoiceConnection } from "@discordjs/voice";
import { Client, GatewayIntentBits, type ChatInputCommandInteraction } from "discord.js";
import { Readable } from "node:stream";
import type { Env } from "../env";
import { logger } from "../logger";
import { createFishTtsAdapter, type TtsAdapter } from "../tts/fish-tts-adapter";
import { loadPersonaData } from "../claude-reply/persona-data-loader";
import { startConversationTranscript } from "./conversation-transcript";
import {
  CONSENT_COMMAND_NAME,
  CONSENT_FORGET_SUBCOMMAND,
  JOIN_CHANNEL_ID_OPTION,
  JOIN_COMMAND_NAME,
  LANGUAGE_COMMAND_NAME,
  LANGUAGE_OPTION,
  LEAVE_COMMAND_NAME,
  PAUSE_COMMAND_NAME,
  registerGuildCommands,
  RESET_COMMAND_NAME,
  RESUME_COMMAND_NAME,
  SAY_COMMAND_NAME,
  SAY_TEXT_OPTION,
  STATUS_COMMAND_NAME,
  SUMMON_COMMAND_NAME,
} from "./commands";
import { handleConsentCommand, type ConsentSubcommand } from "./consent-command";
import { hasConsented, type ConsentRecord } from "./consent-guard";
import { loadConsentRecord, saveConsentRecord } from "./consent-store";
import { isKnownGuild } from "./guild-guard";
import { scrubSpeakerFromAllTranscripts } from "./transcript-redaction";
import { sweepExpiredTranscripts } from "./transcript-retention";
import { GuildVoiceController, type JoinVoiceChannelOptions } from "./guild-voice-controller";
import { isOwner } from "./owner-guard";
import {
  handleOwnerSessionCommand,
  type OwnerSessionCommand,
  type SessionDispatcher,
} from "./owner-session-commands";
import { findOwnerVoiceChannel } from "./owner-summon";
import { handleSayText } from "./say-command";
import { createVoiceConversation, type VoiceConversation } from "./voice-conversation";

const log = logger.child({ module: "bot" });

async function rejectNonOwner(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.reply({ content: "Only the bot owner can run this command.", ephemeral: true });
}

async function rejectUnknownGuild(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.reply({ content: "This bot is not configured for this server.", ephemeral: true });
}

interface LiveVoiceWiring {
  readonly conversation: VoiceConversation;
  getConnection: () => VoiceConnection | undefined;
}

function resolveSpeaker(client: Client, userId: string): string {
  return client.users.cache.get(userId)?.username ?? userId;
}

function isBotUser(client: Client, userId: string): boolean {
  return client.users.cache.get(userId)?.bot ?? false;
}

/** Mirrors handleJoin's own `<#channelId>` reply resolution, but as a plain-text label for the transcript file. */
function resolveChannelLabel(client: Client, channelId: string): string {
  const channel = client.channels.cache.get(channelId);
  if (channel && "name" in channel && typeof channel.name === "string") {
    return `#${channel.name}`;
  }
  return channelId;
}

/** Connects `voiceController` to `options`'s channel and wires up its transcript/receiver. Shared by `/join` and `/summon`. */
async function joinChannel(
  voiceController: GuildVoiceController,
  live: LiveVoiceWiring,
  client: Client,
  options: JoinVoiceChannelOptions,
): Promise<void> {
  await voiceController.join(options);

  const transcript = startConversationTranscript({
    channelLabel: resolveChannelLabel(client, options.channelId),
    botName: loadPersonaData().botName,
  });
  live.conversation.setTranscript(transcript);

  const connection = live.getConnection();
  if (connection) {
    live.conversation.attachReceiver(
      connection.receiver,
      (userId) => resolveSpeaker(client, userId),
      (userId) => isBotUser(client, userId),
    );
  }
}

/** Disconnects `voiceController` and tears down the transcript/memory. Shared by `/leave` and `/summon`. */
async function leaveChannel(voiceController: GuildVoiceController, live: LiveVoiceWiring): Promise<void> {
  await voiceController.leave();

  live.conversation.detach();
  live.conversation.claude.reset();

  live.conversation.getTranscript()?.end();
  live.conversation.setTranscript(undefined);
}

async function handleJoin(
  interaction: ChatInputCommandInteraction,
  voiceController: GuildVoiceController,
  live: LiveVoiceWiring,
): Promise<void> {
  const channelId = interaction.options.getString(JOIN_CHANNEL_ID_OPTION, true);

  // Joining can take longer than Discord's 3s initial-response window (waiting for the
  // voice connection to become ready), so acknowledge immediately and edit afterward.
  await interaction.deferReply({ ephemeral: true });

  try {
    await joinChannel(voiceController, live, interaction.client, {
      channelId,
      guildId: interaction.guildId!,
      adapterCreator: interaction.guild!.voiceAdapterCreator,
    });
  } catch (error) {
    log.error({ error }, "Failed to join voice channel");
    await interaction.editReply({
      content: `Failed to join <#${channelId}>: ${error instanceof Error ? error.message : String(error)}`,
    });
    return;
  }

  await interaction.editReply({ content: `Joined <#${channelId}>.` });
}

async function handleLeave(
  interaction: ChatInputCommandInteraction,
  voiceController: GuildVoiceController,
  live: LiveVoiceWiring,
): Promise<void> {
  await interaction.reply({ content: "Leaving the voice channel once the current reply finishes…", ephemeral: true });
  await leaveChannel(voiceController, live);
}

/**
 * Scans every configured guild for the owner's current voice channel (there's at
 * most one, since a Discord user can only be voice-connected in one guild at a
 * time) and joins it, switching away from whatever the bot is currently connected
 * to first. Logs a line for every guild checked where the owner wasn't found.
 */
async function handleSummon(
  interaction: ChatInputCommandInteraction,
  voiceController: GuildVoiceController,
  live: LiveVoiceWiring,
  env: Env,
): Promise<void> {
  await interaction.deferReply({ ephemeral: true });

  const match = findOwnerVoiceChannel(
    env.DISCORD_GUILDS,
    (guildId) =>
      interaction.client.guilds.cache.get(guildId)?.voiceStates.cache.get(env.OWNER_DISCORD_USER_ID)?.channelId ??
      undefined,
    (guild) => log.info({ guildId: guild.guildId, guildName: guild.name }, "Owner not in a voice channel in this guild"),
  );

  if (!match) {
    await interaction.editReply({ content: "Owner is not currently in a voice channel in any configured server." });
    return;
  }

  try {
    if (voiceController.getSessionInfo().channelId !== undefined) {
      await leaveChannel(voiceController, live);
    }

    await joinChannel(voiceController, live, interaction.client, {
      channelId: match.channelId,
      guildId: match.guildId,
      // Safe: findOwnerVoiceChannel only matched because this guild was in the
      // client's cache (the lookup read its voiceStates to find the owner).
      adapterCreator: interaction.client.guilds.cache.get(match.guildId)!.voiceAdapterCreator,
    });
  } catch (error) {
    log.error({ error }, "Failed to join voice channel via /summon");
    await interaction.editReply({
      content: `Failed to join <#${match.channelId}>: ${error instanceof Error ? error.message : String(error)}`,
    });
    return;
  }

  const content =
    match.guildId === interaction.guildId
      ? `Joined <#${match.channelId}>.`
      : `Joined <#${match.channelId}> in ${match.guildName}.`;
  await interaction.editReply({ content });
}

async function handleSay(
  interaction: ChatInputCommandInteraction,
  voiceController: GuildVoiceController,
  ttsAdapter: TtsAdapter,
  live: LiveVoiceWiring,
): Promise<void> {
  const text = interaction.options.getString(SAY_TEXT_OPTION, true);
  await interaction.reply({ content: "Speaking…", ephemeral: true });

  try {
    await handleSayText(text, {
      tts: ttsAdapter,
      play: (audio) => voiceController.speak(createAudioResource(Readable.from(audio))),
      log: (blockedText) => log.warn({ blockedText }, "Blocked /say text"),
      logBotSpeech: (spokenText) => live.conversation.getTranscript()?.logBot(spokenText),
    });
  } catch (error) {
    log.error({ error }, "Failed to speak /say text");
    await interaction.followUp({
      content: `Failed to speak: ${error instanceof Error ? error.message : String(error)}`,
      ephemeral: true,
    });
  }
}

async function handleConsentInteraction(
  interaction: ChatInputCommandInteraction,
  getConsent: () => ConsentRecord,
  setConsent: (consent: ConsentRecord) => void,
): Promise<void> {
  const subcommand = interaction.options.getSubcommand() as ConsentSubcommand;
  const result = handleConsentCommand(
    subcommand,
    interaction.user.id,
    getConsent(),
    new Date().toISOString(),
    loadPersonaData().botName,
  );
  setConsent(result.consent);

  if (subcommand === CONSENT_FORGET_SUBCOMMAND) {
    scrubSpeakerFromAllTranscripts(resolveSpeaker(interaction.client, interaction.user.id));
  }

  await interaction.reply({ content: result.reply, ephemeral: true });
}

async function handleOwnerSessionCommandInteraction(
  interaction: ChatInputCommandInteraction,
  command: OwnerSessionCommand,
  env: Env,
  dispatcher: SessionDispatcher,
  language?: string,
): Promise<void> {
  const result = handleOwnerSessionCommand(command, interaction.user.id, env.OWNER_DISCORD_USER_ID, dispatcher, language);
  await interaction.reply({ content: result.reply, ephemeral: true });
}

export function createDiscordBot(env: Env): Client {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
    // Cosmetic only. Joining voice channels and all other behavior are unaffected.
    presence: env.APPEAR_OFFLINE ? { status: "invisible" } : undefined,
  });

  // GuildVoiceController's injected `joinVoiceChannel` is wrapped to also capture the
  // real connection (for its `.receiver`), which the testable controller interface
  // deliberately doesn't expose.
  let currentConnection: VoiceConnection | undefined;
  const voiceController = new GuildVoiceController({
    createPlayer: () => new AudioPlayer(),
    joinVoiceChannel: (options) => {
      // selfDeaf defaults to true in @discordjs/voice, which silently drops all
      // incoming voice audio. The bot can speak but never receives anything to
      // transcribe, so the wake word can never fire.
      const connection = joinVoiceChannel({ ...options, selfDeaf: false });
      currentConnection = connection;
      return connection;
    },
  });
  const ttsAdapter = createFishTtsAdapter(env);

  /**
   * Fish Audio TTS is itself unavailable when credits run out, so the warning can't be
   * spoken through it. It's DMed to the owner instead. Throttled so a burst of queued
   * triggers that all hit the same 402 doesn't flood the owner's DMs with duplicates.
   */
  const INSUFFICIENT_CREDITS_NOTICE_COOLDOWN_MS = 5 * 60 * 1000;
  let lastInsufficientCreditsNoticeAt = 0;
  const notifyInsufficientCredits = (): void => {
    const now = Date.now();
    if (now - lastInsufficientCreditsNoticeAt < INSUFFICIENT_CREDITS_NOTICE_COOLDOWN_MS) return;
    lastInsufficientCreditsNoticeAt = now;

    void client.users
      .fetch(env.OWNER_DISCORD_USER_ID)
      .then((owner) => owner.send("⚠️ Fish Audio is out of API credit — I can't speak until it's topped up."))
      .catch((error: unknown) => log.error({ error }, "Failed to DM owner about insufficient Fish Audio credit"));
  };

  // Loaded once at startup and kept in sync on every grant/revoke; speech-capture
  // checks consent via this in-memory record, never by re-reading the file.
  let consentRecord: ConsentRecord = loadConsentRecord();
  const getConsentRecord = (): ConsentRecord => consentRecord;
  const setConsentRecord = (next: ConsentRecord): void => {
    consentRecord = next;
    saveConsentRecord(consentRecord);
  };

  // Best-effort background sweep, not latency-sensitive, so a plain
  // setInterval is fine. Runs once now and then on a recurring interval for
  // the lifetime of the process.
  sweepExpiredTranscripts(env.TRANSCRIPT_RETENTION_DAYS);
  setInterval(() => sweepExpiredTranscripts(env.TRANSCRIPT_RETENTION_DAYS), 24 * 60 * 60 * 1000);

  const live: LiveVoiceWiring = {
    conversation: createVoiceConversation(
      env,
      voiceController,
      ttsAdapter,
      (userId) => hasConsented(userId, consentRecord),
      notifyInsufficientCredits,
    ),
    getConnection: () => currentConnection,
  };

  const sessionDispatcher: SessionDispatcher = {
    getStatus: () => {
      const info = voiceController.getSessionInfo();
      return {
        channelId: info.channelId,
        queuedTriggerCount: live.conversation.getQueuedTriggerCount(),
        uptimeMs: info.connectedAt === undefined ? undefined : Date.now() - info.connectedAt,
        replyLanguage: live.conversation.getLanguage(),
      };
    },
    pause: () => live.conversation.pause(),
    resume: () => live.conversation.resume(),
    reset: () => live.conversation.claude.reset(),
    setLanguage: (language) => live.conversation.setLanguage(language),
  };

  client.once("ready", (readyClient) => {
    log.info(`Discord bot logged in as ${readyClient.user.tag}`);
    registerGuildCommands(env).catch((error: unknown) => {
      log.error({ error }, "Failed to register guild commands");
    });
  });

  client.on("interactionCreate", (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    void (async () => {
      if (!isKnownGuild(interaction.guildId, env.DISCORD_GUILDS)) {
        await rejectUnknownGuild(interaction);
        return;
      }

      // Unlike every other command, /consent is usable by anyone, not just the owner.
      // It bypasses the blanket isOwner gate below rather than changing it.
      if (interaction.commandName === CONSENT_COMMAND_NAME) {
        await handleConsentInteraction(interaction, getConsentRecord, setConsentRecord);
        return;
      }

      if (!isOwner(interaction.user.id, env.OWNER_DISCORD_USER_ID)) {
        await rejectNonOwner(interaction);
        return;
      }

      if (interaction.commandName === JOIN_COMMAND_NAME) {
        await handleJoin(interaction, voiceController, live);
        return;
      }

      if (interaction.commandName === SUMMON_COMMAND_NAME) {
        await handleSummon(interaction, voiceController, live, env);
        return;
      }

      if (interaction.commandName === LEAVE_COMMAND_NAME) {
        await handleLeave(interaction, voiceController, live);
        return;
      }

      if (interaction.commandName === SAY_COMMAND_NAME) {
        await handleSay(interaction, voiceController, ttsAdapter, live);
        return;
      }

      if (interaction.commandName === STATUS_COMMAND_NAME) {
        await handleOwnerSessionCommandInteraction(interaction, "status", env, sessionDispatcher);
        return;
      }

      if (interaction.commandName === PAUSE_COMMAND_NAME) {
        await handleOwnerSessionCommandInteraction(interaction, "pause", env, sessionDispatcher);
        return;
      }

      if (interaction.commandName === RESUME_COMMAND_NAME) {
        await handleOwnerSessionCommandInteraction(interaction, "resume", env, sessionDispatcher);
        return;
      }

      if (interaction.commandName === RESET_COMMAND_NAME) {
        await handleOwnerSessionCommandInteraction(interaction, "reset", env, sessionDispatcher);
        return;
      }

      if (interaction.commandName === LANGUAGE_COMMAND_NAME) {
        const language = interaction.options.getString(LANGUAGE_OPTION, true);
        await handleOwnerSessionCommandInteraction(interaction, "language", env, sessionDispatcher, language);
        return;
      }
    })().catch((error: unknown) => {
      log.error({ error }, `Failed to handle /${interaction.commandName}`);
    });
  });

  return client;
}

export async function startDiscordBot(env: Env): Promise<Client> {
  const client = createDiscordBot(env);
  await client.login(env.DISCORD_BOT_TOKEN);
  return client;
}
