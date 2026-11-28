import { describe, expect, it } from "vitest";
import { isTranscriptExpired } from "./transcript-retention";

const RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const FILE_TIMESTAMP = new Date(2026, 0, 1).getTime();

describe("isTranscriptExpired", () => {
  it("returns false exactly at the retention limit", () => {
    const now = FILE_TIMESTAMP + RETENTION_DAYS * DAY_MS;

    expect(isTranscriptExpired(FILE_TIMESTAMP, now, RETENTION_DAYS)).toBe(false);
  });

  it("returns false one millisecond under the retention limit", () => {
    const now = FILE_TIMESTAMP + RETENTION_DAYS * DAY_MS - 1;

    expect(isTranscriptExpired(FILE_TIMESTAMP, now, RETENTION_DAYS)).toBe(false);
  });

  it("returns true one day over the retention limit", () => {
    const now = FILE_TIMESTAMP + (RETENTION_DAYS + 1) * DAY_MS;

    expect(isTranscriptExpired(FILE_TIMESTAMP, now, RETENTION_DAYS)).toBe(true);
  });
});
