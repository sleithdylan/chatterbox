import { readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { logger } from "../logger";
import type { ClockSource } from "../voice-session/types";

const log = logger.child({ module: "transcript-retention" });

const LOGS_DIR = "logs";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Matches the `YYYY-MM-DD_HH-mm-ss` filename conversation-transcript.ts generates. */
const FILENAME_TIMESTAMP_PATTERN = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})\.txt$/;

/**
 * True when a transcript file created at `filenameTimestamp` (epoch ms) is
 * older than `retentionDays` as of `now` (epoch ms). Pure — takes both
 * times as plain numbers, same `ClockSource`-injection posture as
 * voice-session.ts, rather than reading real elapsed wall-clock time.
 */
export function isTranscriptExpired(filenameTimestamp: number, now: number, retentionDays: number): boolean {
  return now - filenameTimestamp > retentionDays * MS_PER_DAY;
}

/** Parses a `logs/YYYY-MM-DD_HH-mm-ss.txt` filename back into epoch ms, or undefined if it doesn't match. */
function parseFilenameTimestamp(filename: string): number | undefined {
  const match = FILENAME_TIMESTAMP_PATTERN.exec(filename);
  if (!match) return undefined;

  const [, year, month, day, hour, minute, second] = match;
  return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)).getTime();
}

/**
 * Deletes every file under `logs/` older than `retentionDays`, logging and
 * swallowing any per-file I/O error (matching `consent-store.ts`'s/
 * `conversation-transcript.ts`'s existing posture) rather than aborting the
 * rest of the sweep. Not unit tested directly, same as those modules' file
 * I/O; `isTranscriptExpired` carries the tested decision logic.
 */
export function sweepExpiredTranscripts(retentionDays: number, now: ClockSource = Date.now): void {
  let filenames: string[];
  try {
    filenames = readdirSync(LOGS_DIR);
  } catch {
    // No logs/ directory yet — nothing to sweep.
    return;
  }

  const nowMs = now();
  for (const filename of filenames) {
    const timestamp = parseFilenameTimestamp(filename);
    if (timestamp === undefined) continue;

    if (isTranscriptExpired(timestamp, nowMs, retentionDays)) {
      try {
        unlinkSync(join(LOGS_DIR, filename));
      } catch (error) {
        log.error({ error, filename }, "Failed to delete expired transcript file");
      }
    }
  }
}
