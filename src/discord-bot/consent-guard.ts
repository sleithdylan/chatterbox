/** `{ [discordUserId]: isoGrantTimestamp }` — the full set of users who have granted voice-capture consent. */
export type ConsentRecord = Record<string, string>;

/** True when userId has an active consent grant. */
export function hasConsented(userId: string, consent: ConsentRecord): boolean {
  return userId in consent;
}

/** Returns a new record with userId granted as of grantedAt, leaving `consent` untouched. */
export function grantConsent(consent: ConsentRecord, userId: string, grantedAt: string): ConsentRecord {
  return { ...consent, [userId]: grantedAt };
}

/** Returns a new record with userId's grant removed, leaving `consent` untouched. */
export function revokeConsent(consent: ConsentRecord, userId: string): ConsentRecord {
  return Object.fromEntries(Object.entries(consent).filter(([id]) => id !== userId));
}

/**
 * Returns a new record with userId's grant removed, leaving `consent`
 * untouched. Functionally identical to `revokeConsent` today, but kept as
 * its own export so `/consent forget`'s intent reads clearly at the call
 * site and the two actions can diverge later if needed.
 */
export function forgetConsent(consent: ConsentRecord, userId: string): ConsentRecord {
  return Object.fromEntries(Object.entries(consent).filter(([id]) => id !== userId));
}
