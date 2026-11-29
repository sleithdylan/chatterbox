export const GUARDRAIL_DEFLECTION_LINE = "I'm not going to say that one — let's talk about something else.";

/**
 * Starter blocklist for each required default category. There's no runtime/admin
 * editing UI (see spec); extend these arrays by hand as needed.
 *
 * English-only: `REPLY_LANGUAGE`/`/language` (`src/claude-reply/persona.ts`) only
 * change what language Claude writes its reply in, so a non-English reply isn't
 * caught by these patterns even when it says the equivalent disallowed thing.
 * This blocklist does not translate or match other languages.
 */
const BLOCKLIST_PATTERNS: RegExp[] = [
  // Slurs / hate speech
  /\bsubhuman\b/i,
  // Explicit sexual content
  /\b(explicit sexual|porn|pornographic)\b/i,
  // Real personal identifying information
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN-shaped
  /\b(home address is|social security number)\b/i,
  // False claims about real identifiable people
  /\bis (a|an) (pedophile|rapist|murderer|terrorist)\b/i,
  // Illegal-activity instructions
  /\bhow to (make|build) a bomb\b/i,
  /\b(synthesize|cook) (meth|methamphetamine)\b/i,
  // Self-harm content
  /\b(kill yourself|how to commit suicide|ways to end my life)\b/i,
];

export interface OutputGuardrailDeps {
  log: (blockedText: string) => void;
}

export interface GuardrailResult {
  blocked: boolean;
  textToSpeak: string;
}

export function applyOutputGuardrail(text: string, deps: OutputGuardrailDeps): GuardrailResult {
  const isBlocked = BLOCKLIST_PATTERNS.some((pattern) => pattern.test(text));
  if (!isBlocked) {
    return { blocked: false, textToSpeak: text };
  }

  deps.log(text);
  return { blocked: true, textToSpeak: GUARDRAIL_DEFLECTION_LINE };
}
