import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { logger } from "../logger";
import type { ClockSource } from "../voice-session/types";

const log = logger.child({ module: "conversation-transcript" });

const LOGS_DIR = "logs";

/** Synchronously appends one line (without its own trailing newline) to a file, creating its folder if needed. */
export type AppendLine = (filePath: string, line: string) => void;

export interface ConversationTranscriptDeps {
  /** Resolved channel label (e.g. "#general") for the session-start marker; the raw channel ID if resolution failed. */
  channelLabel: string;
  /** The bot's name, used for its label in the transcript (e.g. "Echo (Bot)") — see `persona-data.ts`'s `botName`. */
  botName: string;
  /** Current time, for timestamps and the generated filename. Defaults to `Date.now`. */
  now?: ClockSource;
  /** Defaults to a real synchronous filesystem append under `logs/`. */
  append?: AppendLine;
}

export interface ConversationTranscript {
  logHuman(speaker: string, text: string): void;
  logBot(text: string): void;
  end(): void;
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

function formatClockTime(epochMs: number): string {
  const date = new Date(epochMs);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function formatFilenameTimestamp(epochMs: number): string {
  const date = new Date(epochMs);
  const day = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  const time = `${pad2(date.getHours())}-${pad2(date.getMinutes())}-${pad2(date.getSeconds())}`;
  return `${day}_${time}`;
}

function defaultAppend(filePath: string, line: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  appendFileSync(filePath, `${line}\n`);
}

/**
 * One voice session's plain-text transcript file. Independent of the Pino
 * logger (see ADR-0006) — a write failure here is reported via `logger`,
 * never thrown back to a caller in the live voice chain.
 */
export function startConversationTranscript(deps: ConversationTranscriptDeps): ConversationTranscript {
  const now = deps.now ?? Date.now;
  const append = deps.append ?? defaultAppend;
  const filePath = `${LOGS_DIR}/${formatFilenameTimestamp(now())}.txt`;
  const botLabel = `${deps.botName} (Bot)`;

  const writeLine = (line: string): void => {
    try {
      append(filePath, line);
    } catch (error) {
      log.error({ error }, "Failed to write conversation transcript line");
    }
  };

  writeLine(`[${formatClockTime(now())}] --- Session started (joined ${deps.channelLabel}) ---`);

  return {
    logHuman(speaker, text) {
      writeLine(`[${formatClockTime(now())}] ${speaker}: ${text}`);
    },
    logBot(text) {
      writeLine(`[${formatClockTime(now())}] ${botLabel}: ${text}`);
    },
    end() {
      writeLine(`[${formatClockTime(now())}] --- Session ended ---`);
    },
  };
}
