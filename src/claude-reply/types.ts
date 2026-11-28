export type ClaudeMessageRole = "user" | "assistant";

export interface ClaudeMessage {
  role: ClaudeMessageRole;
  content: string;
}

export interface CreateMessageParams {
  system: string;
  messages: ClaudeMessage[];
  maxTokens: number;
}

export interface ClaudeClient {
  createMessage(params: CreateMessageParams): Promise<string>;
}

export interface ConversationExchange {
  speaker: string;
  content: string;
  reply: string;
}
