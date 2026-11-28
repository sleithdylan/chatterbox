import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { logger } from "../logger";
import type { ConsentRecord } from "./consent-guard";

const log = logger.child({ module: "consent-store" });

const CONSENT_FILE_PATH = "data/consent.json";

/**
 * Thin persistence adapter for `ConsentRecord`, mirroring
 * conversation-transcript.ts's posture: I/O errors are logged and
 * swallowed, never thrown into the live voice/command chain. Not unit
 * tested directly, same as that module's file I/O.
 */
export function loadConsentRecord(filePath: string = CONSENT_FILE_PATH): ConsentRecord {
  if (!existsSync(filePath)) {
    return {};
  }

  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as ConsentRecord;
  } catch (error) {
    log.error({ error }, "Failed to read consent record; starting with an empty one");
    return {};
  }
}

export function saveConsentRecord(consent: ConsentRecord, filePath: string = CONSENT_FILE_PATH): void {
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, JSON.stringify(consent, null, 2));
  } catch (error) {
    log.error({ error }, "Failed to write consent record");
  }
}
