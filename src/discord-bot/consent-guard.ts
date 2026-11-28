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
