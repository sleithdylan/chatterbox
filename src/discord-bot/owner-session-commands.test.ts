import { describe, expect, it, vi } from "vitest";
import { handleOwnerSessionCommand, type OwnerSessionCommand, type SessionDispatcher } from "./owner-session-commands";

const OWNER_ID = "owner-1";
const OTHER_USER_ID = "someone-else";

function fakeDispatcher(overrides: Partial<SessionDispatcher> = {}): SessionDispatcher {
  return {
    getStatus: vi.fn(() => ({ channelId: "c1", queuedTriggerCount: 0, uptimeMs: 0, replyLanguage: "English" })),
    pause: vi.fn(),
    resume: vi.fn(),
    reset: vi.fn(),
    setLanguage: vi.fn(),
    ...overrides,
  };
}

const COMMANDS: OwnerSessionCommand[] = ["status", "pause", "resume", "reset", "language"];

describe("handleOwnerSessionCommand owner enforcement", () => {
  it.each(COMMANDS)("rejects %s from a non-owner without calling the dispatcher", (command) => {
    const dispatcher = fakeDispatcher();

    const result = handleOwnerSessionCommand(command, OTHER_USER_ID, OWNER_ID, dispatcher, "Spanish");

    expect(result.rejected).toBe(true);
    expect(result.reply).toBe("Only the bot owner can run this command.");
    expect(dispatcher.getStatus).not.toHaveBeenCalled();
    expect(dispatcher.pause).not.toHaveBeenCalled();
    expect(dispatcher.resume).not.toHaveBeenCalled();
    expect(dispatcher.reset).not.toHaveBeenCalled();
    expect(dispatcher.setLanguage).not.toHaveBeenCalled();
  });

  it.each(COMMANDS)("allows %s from the owner", (command) => {
    const dispatcher = fakeDispatcher();

    const result = handleOwnerSessionCommand(command, OWNER_ID, OWNER_ID, dispatcher, "Spanish");

    expect(result.rejected).toBe(false);
  });
});

describe("handleOwnerSessionCommand delegation", () => {
  it("delegates /status to the dispatcher and reports the channel, queue size, uptime, and reply language", () => {
    const dispatcher = fakeDispatcher({
      getStatus: vi.fn(() => ({ channelId: "c42", queuedTriggerCount: 3, uptimeMs: 125_000, replyLanguage: "French" })),
    });

    const result = handleOwnerSessionCommand("status", OWNER_ID, OWNER_ID, dispatcher);

    expect(dispatcher.getStatus).toHaveBeenCalled();
    expect(result.reply).toContain("<#c42>");
    expect(result.reply).toContain("3 trigger(s) queued");
    expect(result.reply).toContain("2m 5s");
    expect(result.reply).toContain("French");
  });

  it("reports not connected and no uptime when there is no active session", () => {
    const dispatcher = fakeDispatcher({
      getStatus: vi.fn(() => ({ channelId: undefined, queuedTriggerCount: 0, uptimeMs: undefined, replyLanguage: "English" })),
    });

    const result = handleOwnerSessionCommand("status", OWNER_ID, OWNER_ID, dispatcher);

    expect(result.reply).toContain("no voice channel");
    expect(result.reply).toContain("not running");
  });

  it("delegates /pause to the dispatcher's pause operation", () => {
    const dispatcher = fakeDispatcher();

    handleOwnerSessionCommand("pause", OWNER_ID, OWNER_ID, dispatcher);

    expect(dispatcher.pause).toHaveBeenCalledTimes(1);
    expect(dispatcher.resume).not.toHaveBeenCalled();
    expect(dispatcher.reset).not.toHaveBeenCalled();
  });

  it("delegates /resume to the dispatcher's resume operation", () => {
    const dispatcher = fakeDispatcher();

    handleOwnerSessionCommand("resume", OWNER_ID, OWNER_ID, dispatcher);

    expect(dispatcher.resume).toHaveBeenCalledTimes(1);
    expect(dispatcher.pause).not.toHaveBeenCalled();
    expect(dispatcher.reset).not.toHaveBeenCalled();
  });

  it("delegates /reset to the dispatcher's reset operation", () => {
    const dispatcher = fakeDispatcher();

    handleOwnerSessionCommand("reset", OWNER_ID, OWNER_ID, dispatcher);

    expect(dispatcher.reset).toHaveBeenCalledTimes(1);
    expect(dispatcher.pause).not.toHaveBeenCalled();
    expect(dispatcher.resume).not.toHaveBeenCalled();
  });

  it("delegates /language to the dispatcher's setLanguage operation with the chosen value", () => {
    const dispatcher = fakeDispatcher();

    const result = handleOwnerSessionCommand("language", OWNER_ID, OWNER_ID, dispatcher, "Japanese");

    expect(dispatcher.setLanguage).toHaveBeenCalledWith("Japanese");
    expect(dispatcher.pause).not.toHaveBeenCalled();
    expect(dispatcher.resume).not.toHaveBeenCalled();
    expect(dispatcher.reset).not.toHaveBeenCalled();
    expect(result.reply).toContain("Japanese");
  });
});
