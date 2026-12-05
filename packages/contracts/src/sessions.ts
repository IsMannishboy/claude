/**
 * Redis keys of api's session cache.
 *   session:<sid>           -> JSON of the authenticated user (TTL)
 *   user-sessions:<userId>  -> SET of sids cached for that user
 * api writes them; web deletes them on logout / user change / delete.
 */
export const sessionKey = (sid: string): string => `session:${sid}`
export const userSessionsKey = (userId: number | string): string => `user-sessions:${userId}`

/** Payload's auth cookie (cookiePrefix "payload"). */
export const PAYLOAD_COOKIE = 'payload-token'
