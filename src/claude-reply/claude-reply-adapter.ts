import type { Env } from "../env";
import { loadPersonaData } from "./persona-data-loader";
import type { PersonaData } from "./persona-data-schema";
import { buildPersonaSystemPrompt } from "./persona";
import { ACTIVE_PERSONA } from "./persona-config";
import type { ClaudeClient, ConversationExchange } from "./types";

/** Keeps replies to roughly 1-2 spoken sentences. */
const MAX_REPLY_TOKENS = 120;

/** Rolling window of recent exchanges kept as context, scoped to one voice session. */
const MEMORY_WINDOW = 6;

export interface ClaudeReplyAdapter {
  reply(speaker: string, content: string): Promise<string>;
  /** Clears rolling memory — called on `/leave` and `/reset`. */
  reset(): void;
}

/**
 * Generates in-character persona replies via a Haiku-tier Claude client. Memory
 * lives only in process memory for the current voice session; it is never
 * persisted across restarts.
 */
export function createClaudeReplyAdapter(
  env: Env,
  client: ClaudeClient,
  getReplyLanguage: () => string = () => env.REPLY_LANGUAGE,
  personaData: PersonaData = loadPersonaData(),
): ClaudeReplyAdapter {
  let memory: ConversationExchange[] = [];

  return {
    async reply(speaker: string, content: string): Promise<string> {
      const systemPrompt = buildPersonaSystemPrompt(env.IS_OWNER_VOICE, getReplyLanguage(), ACTIVE_PERSONA, personaData);
      const messages = memory.flatMap((exchange) => [
        { role: "user" as const, content: `${exchange.speaker}: ${exchange.content}` },
        { role: "assistant" as const, content: exchange.reply },
      ]);
      messages.push({ role: "user" as const, content: `${speaker}: ${content}` });

      const replyText = await client.createMessage({
        system: systemPrompt,
        messages,
        maxTokens: MAX_REPLY_TOKENS,
      });

      memory = [...memory, { speaker, content, reply: replyText }].slice(-MEMORY_WINDOW);

      return replyText;
    },
    reset(): void {
      memory = [];
    },
  };
}
