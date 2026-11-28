import type { Env } from "../env";
import type { ClaudeClient } from "./types";

const ANTHROPIC_MESSAGES_ENDPOINT = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_API_VERSION = "2023-06-01";
const HAIKU_MODEL = "claude-haiku-5-5";

interface AnthropicContentBlock {
  type: string;
  text?: string;
}

interface AnthropicMessagesResponse {
  content: AnthropicContentBlock[];
}

/** Calls Anthropic's Messages API directly (Haiku-tier model), no SDK dependency. */
export function createAnthropicClient(env: Env): ClaudeClient {
  return {
    async createMessage({ system, messages, maxTokens }): Promise<string> {
      const response = await fetch(ANTHROPIC_MESSAGES_ENDPOINT, {
        method: "POST",
        headers: {
          "x-api-key": env.ANTHROPIC_API_KEY,
          "anthropic-version": ANTHROPIC_API_VERSION,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: HAIKU_MODEL,
          system,
          messages,
          max_tokens: maxTokens,
        }),
      });

      if (!response.ok) {
        throw new Error(`Anthropic Messages API request failed with status ${response.status}`);
      }

      const body = (await response.json()) as AnthropicMessagesResponse;
      const textBlock = body.content.find((block) => block.type === "text");
      if (!textBlock?.text) {
        throw new Error("Anthropic Messages API returned no text content (likely a refusal or empty completion)");
      }
      return textBlock.text;
    },
  };
}
