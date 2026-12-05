/**
 * Shared contract with apps/web (src/lib/sessionCache.ts):
 *   session:<sid>             -> JSON of the authenticated user (TTL)
 *   user-sessions:<userId>    -> SET of sids cached for that user
 * api writes, web invalidates on logout / user change / delete.
 */
export const sessionKey = (sid: string) => `session:${sid}`;
export const userSessionsKey = (userId: number | string) =>
  `user-sessions:${userId}`;
