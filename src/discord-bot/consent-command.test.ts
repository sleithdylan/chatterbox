import { describe, expect, it } from "vitest";
import { CONSENT_FORGET_SUBCOMMAND, CONSENT_GRANT_SUBCOMMAND, CONSENT_REVOKE_SUBCOMMAND } from "./commands";
import { handleConsentCommand } from "./consent-command";
import type { ConsentRecord } from "./consent-guard";

const GRANTED_AT = "2024-01-01T00:00:00.000Z";
const BOT_NAME = "Echo";

describe("handleConsentCommand grant", () => {
  it("adds the invoking user to the returned consent record", () => {
    const consent: ConsentRecord = {};

    const result = handleConsentCommand(CONSENT_GRANT_SUBCOMMAND, "111", consent, GRANTED_AT, BOT_NAME);

    expect(result.consent).toEqual({ "111": GRANTED_AT });
  });

  it("replies with a grant confirmation", () => {
    const result = handleConsentCommand(CONSENT_GRANT_SUBCOMMAND, "111", {}, GRANTED_AT, BOT_NAME);

    expect(result.reply).toBe("Consent granted — Echo can now transcribe your voice.");
  });

  it("leaves the input record untouched", () => {
    const consent: ConsentRecord = {};

    handleConsentCommand(CONSENT_GRANT_SUBCOMMAND, "111", consent, GRANTED_AT, BOT_NAME);

    expect(consent).toEqual({});
  });
});

describe("handleConsentCommand revoke", () => {
  it("removes the invoking user from the returned consent record", () => {
    const consent: ConsentRecord = { "111": GRANTED_AT };

    const result = handleConsentCommand(CONSENT_REVOKE_SUBCOMMAND, "111", consent, GRANTED_AT, BOT_NAME);

    expect(result.consent).toEqual({});
  });

  it("replies with a revoke confirmation", () => {
    const result = handleConsentCommand(CONSENT_REVOKE_SUBCOMMAND, "111", { "111": GRANTED_AT }, GRANTED_AT, BOT_NAME);

    expect(result.reply).toBe("Consent revoked — Echo will no longer transcribe your voice.");
  });

  it("leaves other users' grants in the returned record untouched", () => {
    const consent: ConsentRecord = { "111": GRANTED_AT, "222": GRANTED_AT };

    const result = handleConsentCommand(CONSENT_REVOKE_SUBCOMMAND, "111", consent, GRANTED_AT, BOT_NAME);

    expect(result.consent).toEqual({ "222": GRANTED_AT });
  });
});

describe("handleConsentCommand forget", () => {
  it("removes the invoking user from the returned consent record", () => {
    const consent: ConsentRecord = { "111": GRANTED_AT };

    const result = handleConsentCommand(CONSENT_FORGET_SUBCOMMAND, "111", consent, GRANTED_AT, BOT_NAME);

    expect(result.consent).toEqual({});
  });

  it("replies with a forget confirmation distinct from revoke's", () => {
    const result = handleConsentCommand(CONSENT_FORGET_SUBCOMMAND, "111", { "111": GRANTED_AT }, GRANTED_AT, BOT_NAME);

    expect(result.reply).toBe("Your consent has been revoked and your past transcript lines have been removed.");
  });

  it("leaves other users' grants in the returned record untouched", () => {
    const consent: ConsentRecord = { "111": GRANTED_AT, "222": GRANTED_AT };

    const result = handleConsentCommand(CONSENT_FORGET_SUBCOMMAND, "111", consent, GRANTED_AT, BOT_NAME);

    expect(result.consent).toEqual({ "222": GRANTED_AT });
  });
});
