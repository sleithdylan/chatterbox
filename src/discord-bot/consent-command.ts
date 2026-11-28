import { CONSENT_FORGET_SUBCOMMAND, CONSENT_GRANT_SUBCOMMAND, CONSENT_REVOKE_SUBCOMMAND } from "./commands";
import { forgetConsent, grantConsent, revokeConsent, type ConsentRecord } from "./consent-guard";

export type ConsentSubcommand =
  | typeof CONSENT_GRANT_SUBCOMMAND
  | typeof CONSENT_REVOKE_SUBCOMMAND
  | typeof CONSENT_FORGET_SUBCOMMAND;

export interface ConsentCommandResult {
  /** The updated consent record to persist. */
  consent: ConsentRecord;
  /** Reply text to send back to the invoking user (always ephemeral). */
  reply: string;
}

/**
 * Runs `/consent grant` or `/consent revoke` for one user against the
 * in-memory `ConsentRecord`, returning the updated record for the caller
 * to persist. Pure and Discord-independent, same testing posture as
 * owner-session-commands.ts.
 */
export function handleConsentCommand(
  subcommand: ConsentSubcommand,
  userId: string,
  consent: ConsentRecord,
  grantedAt: string,
  botName: string,
): ConsentCommandResult {
  if (subcommand === CONSENT_GRANT_SUBCOMMAND) {
    return {
      consent: grantConsent(consent, userId, grantedAt),
      reply: `Consent granted — ${botName} can now transcribe your voice.`,
    };
  }

  if (subcommand === CONSENT_FORGET_SUBCOMMAND) {
    return {
      consent: forgetConsent(consent, userId),
      reply: "Your consent has been revoked and your past transcript lines have been removed.",
    };
  }

  return {
    consent: revokeConsent(consent, userId),
    reply: `Consent revoked — ${botName} will no longer transcribe your voice.`,
  };
}
