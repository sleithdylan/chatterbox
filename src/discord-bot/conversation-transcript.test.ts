import { describe, expect, it, vi } from "vitest";
import { startConversationTranscript } from "./conversation-transcript";

const FIXED_START_MS = new Date(2026, 10, 27, 14, 32, 5).getTime();
const BOT_NAME = "Echo";

describe("startConversationTranscript", () => {
  it("writes a session-start marker with the channel label to a logs/<timestamp>.txt file on creation", () => {
    const append = vi.fn();

    startConversationTranscript({ channelLabel: "#general", botName: BOT_NAME, now: () => FIXED_START_MS, append });

    expect(append).toHaveBeenCalledTimes(1);
    expect(append).toHaveBeenCalledWith(
      "logs/2026-11-27_14-32-05.txt",
      "[14:32:05] --- Session started (joined #general) ---",
    );
  });

  it("formats a human line as [HH:MM:SS] <speaker>: <text>", () => {
    const append = vi.fn();
    const now = vi.fn(() => FIXED_START_MS);
    const transcript = startConversationTranscript({ channelLabel: "#general", botName: BOT_NAME, now, append });

    now.mockReturnValue(FIXED_START_MS + 5_000);
    transcript.logHuman("alice", "what's the weather like?");

    expect(append).toHaveBeenLastCalledWith(
      "logs/2026-11-27_14-32-05.txt",
      "[14:32:10] alice: what's the weather like?",
    );
  });

  it("formats a bot line with the '<botName> (Bot)' label", () => {
    const append = vi.fn();
    const now = vi.fn(() => FIXED_START_MS);
    const transcript = startConversationTranscript({ channelLabel: "#general", botName: BOT_NAME, now, append });

    now.mockReturnValue(FIXED_START_MS + 10_000);
    transcript.logBot("hey there");

    expect(append).toHaveBeenLastCalledWith("logs/2026-11-27_14-32-05.txt", "[14:32:15] Echo (Bot): hey there");
  });

  it("appends a session-end marker on end()", () => {
    const append = vi.fn();
    const now = vi.fn(() => FIXED_START_MS);
    const transcript = startConversationTranscript({ channelLabel: "#general", botName: BOT_NAME, now, append });

    now.mockReturnValue(FIXED_START_MS + 29 * 60 * 1000);
    transcript.end();

    expect(append).toHaveBeenLastCalledWith("logs/2026-11-27_14-32-05.txt", "[15:01:05] --- Session ended ---");
  });

  it("routes logHuman, logBot, and end to the same file across multiple calls", () => {
    const append = vi.fn();
    const transcript = startConversationTranscript({
      channelLabel: "#general",
      botName: BOT_NAME,
      now: () => FIXED_START_MS,
      append,
    });

    transcript.logHuman("alice", "hi");
    transcript.logBot("hello");
    transcript.end();

    const filePaths = append.mock.calls.map((call) => call[0]);
    expect(new Set(filePaths)).toEqual(new Set(["logs/2026-11-27_14-32-05.txt"]));
  });

  it("falls back to the raw channel ID as the label when the caller passes one through", () => {
    const append = vi.fn();

    startConversationTranscript({ channelLabel: "123456789", botName: BOT_NAME, now: () => FIXED_START_MS, append });

    expect(append).toHaveBeenCalledWith(
      "logs/2026-11-27_14-32-05.txt",
      "[14:32:05] --- Session started (joined 123456789) ---",
    );
  });

  it("reports a write failure via the logger instead of throwing", () => {
    const append = vi.fn(() => {
      throw new Error("disk full");
    });

    expect(() => {
      const transcript = startConversationTranscript({
        channelLabel: "#general",
        botName: BOT_NAME,
        now: () => FIXED_START_MS,
        append,
      });
      transcript.logHuman("alice", "hi");
      transcript.logBot("hello");
      transcript.end();
    }).not.toThrow();
  });
});
