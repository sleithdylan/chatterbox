import { describe, expect, it, vi } from "vitest";
import type { Env } from "../env";
import { createClaudeReplyAdapter, type ClaudeReplyAdapter } from "./claude-reply-adapter";
import { EXPRESSION_TAG_EXAMPLES, type PersonaId } from "./persona";
import type { PersonaData } from "./persona-data-schema";
import type { ClaudeClient, CreateMessageParams } from "./types";

const TEST_PERSONA_DATA: PersonaData = {
  botName: "Echo",
  creatorName: "Taylor",
  personalityDescription: "upbeat, curious, a little goofy",
  games: [{ game: "Example Game", description: "a game the group plays most weekends" }],
  friendGroup: ["Sam", "Jordan"],
  currentGrind: { game: "New Release", description: "the current obsession" },
  wakeWordAliases: [],
  twoTokenWakeWordAliases: [],
};

function fakeClaudeClient(reply: string | string[]): ClaudeClient {
  const replies = Array.isArray(reply) ? reply : [reply];
  let call = 0;
  const createMessage = vi.fn(async (): Promise<string> => {
    const next = replies[Math.min(call, replies.length - 1)];
    call += 1;
    return next;
  });
  return { createMessage };
}

/** Builds an adapter with sane defaults so each test only overrides what it cares about. */
function makeAdapter(options: {
  client: ClaudeClient;
  isOwnerVoice?: boolean;
  replyLanguage?: string;
  persona?: PersonaId;
  getReplyLanguage?: () => string;
  personaData?: PersonaData;
  memoryEnabled?: boolean;
}): ClaudeReplyAdapter {
  const {
    client,
    isOwnerVoice = true,
    replyLanguage = "English",
    persona = "normal",
    getReplyLanguage,
    personaData = TEST_PERSONA_DATA,
    memoryEnabled = true,
  } = options;
  return createClaudeReplyAdapter(
    {
      IS_OWNER_VOICE: isOwnerVoice,
      REPLY_LANGUAGE: replyLanguage,
      PERSONA: persona,
      CONVERSATION_MEMORY_ENABLED: memoryEnabled,
    } as Env,
    client,
    getReplyLanguage,
    personaData,
  );
}

describe("createClaudeReplyAdapter", () => {
  it("includes the no-impersonation clause in the system prompt when IS_OWNER_VOICE is true", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client, isOwnerVoice: true });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.system).toMatch(/not [\s\S]*the real/i);
  });

  it("omits the no-impersonation clause when IS_OWNER_VOICE is false", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client, isOwnerVoice: false });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.system).not.toMatch(/not [\s\S]*the real/i);
  });

  it("defaults the reply-language clause to the env's REPLY_LANGUAGE", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client, replyLanguage: "Spanish" });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.system).toMatch(/Spanish/);
  });

  it("tells Claude to match the speaker's own language when replyLanguage is Auto", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client, replyLanguage: "Auto" });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.system).toMatch(/same language the person just spoke/i);
  });

  it("uses a supplied getReplyLanguage override instead of the env default, and re-reads it on every call", async () => {
    const client = fakeClaudeClient(["hey there", "hola"]);
    let language = "English";
    const adapter = makeAdapter({ client, getReplyLanguage: () => language });

    await adapter.reply("alice", "hello Echo");
    language = "French";
    await adapter.reply("alice", "hello again");

    const [firstParams, secondParams] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[0] as CreateMessageParams,
    );
    expect(firstParams.system).toMatch(/English/);
    expect(secondParams.system).toMatch(/French/);
  });

  it("instructs the bot to attribute its creation to the loaded persona data's creatorName, regardless of IS_OWNER_VOICE", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client, isOwnerVoice: false });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.system).toMatch(new RegExp(`created by ${TEST_PERSONA_DATA.creatorName}`, "i"));
  });

  it("builds the gamer-slang clause from the loaded persona data's games, friendGroup, and currentGrind", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client, persona: "gamer-slang" });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.system).toContain(TEST_PERSONA_DATA.games[0]!.game);
    expect(params.system).toContain(TEST_PERSONA_DATA.games[0]!.description);
    for (const friend of TEST_PERSONA_DATA.friendGroup) {
      expect(params.system).toContain(friend);
    }
    expect(params.system).toContain(TEST_PERSONA_DATA.currentGrind!.game);
    expect(params.system).toContain(TEST_PERSONA_DATA.currentGrind!.description);
  });

  it("builds the character-blurb clause from the loaded persona data's personalityDescription", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.system).toContain(TEST_PERSONA_DATA.personalityDescription);
  });

  it("includes expression-tag examples and the sentence-level tag-count instruction", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    for (const tag of EXPRESSION_TAG_EXAMPLES) {
      expect(params.system).toContain(tag);
    }
    expect(params.system).toMatch(/never stack more than 3 bracket cues/i);
  });

  it("instructs one-sentence replies by default, longer only when genuinely needed", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.system).toMatch(/one sentence/i);
  });

  it("constrains output length via maxTokens", async () => {
    const client = fakeClaudeClient("hey there");
    const adapter = makeAdapter({ client });

    await adapter.reply("alice", "hello Echo");

    const [params] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [CreateMessageParams];
    expect(params.maxTokens).toBeLessThanOrEqual(300);
  });

  it("includes prior exchanges from rolling memory on a subsequent call", async () => {
    const client = fakeClaudeClient(["nice to meet you", "sure thing"]);
    const adapter = makeAdapter({ client });

    await adapter.reply("alice", "hello Echo");
    await adapter.reply("bob", "what did alice say");

    const [, secondParams] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[0] as CreateMessageParams,
    );
    expect(secondParams.messages).toEqual([
      { role: "user", content: "alice: hello Echo" },
      { role: "assistant", content: "nice to meet you" },
      { role: "user", content: "bob: what did alice say" },
    ]);
  });

  it("does not carry prior exchanges into the next call when CONVERSATION_MEMORY_ENABLED is false", async () => {
    const client = fakeClaudeClient(["nice to meet you", "sure thing"]);
    const adapter = makeAdapter({ client, memoryEnabled: false });

    await adapter.reply("alice", "hello Echo");
    await adapter.reply("bob", "what did alice say");

    const [, secondParams] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[0] as CreateMessageParams,
    );
    expect(secondParams.messages).toEqual([{ role: "user", content: "bob: what did alice say" }]);
  });

  it("clears rolling memory on reset", async () => {
    const client = fakeClaudeClient(["nice to meet you", "sure thing"]);
    const adapter = makeAdapter({ client });

    await adapter.reply("alice", "hello Echo");
    adapter.reset();
    await adapter.reply("bob", "what did alice say");

    const [, secondParams] = (client.createMessage as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[0] as CreateMessageParams,
    );
    expect(secondParams.messages).toEqual([{ role: "user", content: "bob: what did alice say" }]);
  });
});
