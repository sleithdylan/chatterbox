import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { logger } from "../logger";

const log = logger.child({ module: "transcript-redaction" });

const LOGS_DIR = "logs";

/** Matches a transcript line's `[HH:MM:SS] <speaker>:` prefix, capturing the speaker label. */
const SPEAKER_LINE_PATTERN = /^\[\d{2}:\d{2}:\d{2}\] (.+?): /;

/**
 * Removes every line in `transcriptText` whose `[HH:MM:SS] <speaker>:` prefix
 * matches `speakerLabel` exactly, leaving every other line (other
 * participants, the bot's own `<botName> (Bot)` lines, and session
 * start/end markers, which carry no speaker prefix at all) byte-for-byte
 * unchanged. Pure — no file I/O.
 */
export function scrubSpeakerLines(transcriptText: string, speakerLabel: string): string {
  return transcriptText
    .split("\n")
    .filter((line) => {
      const match = SPEAKER_LINE_PATTERN.exec(line);
      return !(match && match[1] === speakerLabel);
    })
    .join("\n");
}

/**
 * Scrubs `speakerLabel`'s lines from every transcript file under `logs/`,
 * matching `consent-store.ts`'s/`conversation-transcript.ts`'s posture of
 * logging and swallowing I/O errors rather than throwing into the live
 * command chain. Not unit tested directly, same as those modules' file I/O.
 */
export function scrubSpeakerFromAllTranscripts(speakerLabel: string): void {
  let filenames: string[];
  try {
    filenames = readdirSync(LOGS_DIR);
  } catch {
    // No logs/ directory yet — nothing to scrub.
    return;
  }

  for (const filename of filenames) {
    const filePath = join(LOGS_DIR, filename);
    try {
      const original = readFileSync(filePath, "utf8");
      const scrubbed = scrubSpeakerLines(original, speakerLabel);
      if (scrubbed !== original) {
        writeFileSync(filePath, scrubbed);
      }
    } catch (error) {
      log.error({ error, filePath }, "Failed to scrub transcript file");
    }
  }
}
