export function isOwner(userId: string, ownerId: string): boolean {
  return userId === ownerId;
}
