import { isOwner } from "./owner-guard";

export interface SessionStatus {
  /** The voice channel currently joined, or undefined if not connected. */
  channelId: string | undefined;
  /** Wake-word triggers currently queued, waiting for the bot to go idle. */
  queuedTriggerCount: number;
  /** How long the current session has been running, in milliseconds — undefined if not connected. */
  uptimeMs: number | undefined;
  /** The reply language currently in effect (the `REPLY_LANGUAGE` env default, or a `/language` override). */
  replyLanguage: string;
}

/** The underlying session operations `/status`, `/pause`, `/resume`, `/reset`, and `/language` delegate to. */
export interface SessionDispatcher {
  getStatus(): SessionStatus;
  pause(): void;
  resume(): void;
  reset(): void;
  /** Overrides the reply language for the current run only; reverts to `REPLY_LANGUAGE` on restart. */
  setLanguage(language: string): void;
}

export type OwnerSessionCommand = "status" | "pause" | "resume" | "reset" | "language";

export interface OwnerSessionCommandResult {
  /** True when the invoking user wasn't the owner and the command was rejected without running. */
  rejected: boolean;
  /** Reply text to send back to the invoking user. */
  reply: string;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function formatStatus(status: SessionStatus): string {
  const channel = status.channelId ? `<#${status.channelId}>` : "no voice channel";
  const uptime = status.uptimeMs === undefined ? "not running" : formatDuration(status.uptimeMs);
  return `Connected to ${channel}. ${status.queuedTriggerCount} trigger(s) queued. Session uptime: ${uptime}. Reply language: ${status.replyLanguage}.`;
}

/**
 * Runs one of the five owner-only session commands against `dispatcher`,
 * gating non-owner invocations the same way as every other command. Pure
 * and Discord-independent, so it's testable with a faked dispatcher.
 * `language` is only used by the `"language"` command.
 */
export function handleOwnerSessionCommand(
  command: OwnerSessionCommand,
  invokingUserId: string,
  ownerId: string,
  dispatcher: SessionDispatcher,
  language?: string,
): OwnerSessionCommandResult {
  if (!isOwner(invokingUserId, ownerId)) {
    return { rejected: true, reply: "Only the bot owner can run this command." };
  }

  switch (command) {
    case "status":
      return { rejected: false, reply: formatStatus(dispatcher.getStatus()) };
    case "pause":
      dispatcher.pause();
      return { rejected: false, reply: "Paused — ignoring wake-word triggers until /resume." };
    case "resume":
      dispatcher.resume();
      return { rejected: false, reply: "Resumed — listening for wake-word triggers again." };
    case "reset":
      dispatcher.reset();
      return { rejected: false, reply: "Rolling conversation memory cleared." };
    case "language": {
      if (language === undefined) {
        throw new Error("The 'language' command requires a language argument");
      }
      dispatcher.setLanguage(language);
      return { rejected: false, reply: `Reply language set to ${language} for the current run.` };
    }
  }
}
