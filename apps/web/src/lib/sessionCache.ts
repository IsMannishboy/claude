import { Redis } from 'ioredis'

/**
 * Shared contract with apps/api (src/auth/session-cache.ts):
 *   session:<sid>             -> JSON of the authenticated user (TTL)
 *   user-sessions:<userId>    -> SET of sids cached for that user
 *
 * apps/api fills the cache; web only invalidates it when a user logs out,
 * changes (role, password, email) or is deleted, so api never serves stale sessions.
 * Payload's own users_sessions table stays the source of truth.
 */
export const sessionKey = (sid: string) => `session:${sid}`
export const userSessionsKey = (userId: number | string) => `user-sessions:${userId}`

let client: Redis | null | undefined

function redis(): Redis | null {
  if (client !== undefined) return client
  const url = process.env.REDIS_URL
  client = url ? new Redis(url, { maxRetriesPerRequest: 1, lazyConnect: false }) : null
  client?.on('error', () => {
    // Logged once per failed command below; avoid noisy reconnect spam.
  })
  return client
}

/** Drop every cached api session of a user. Never throws: Redis is only a cache. */
export async function invalidateUserSessions(
  userId: number | string,
  log?: { warn: (msg: string) => void },
): Promise<void> {
  const r = redis()
  if (!r) return
  try {
    const key = userSessionsKey(userId)
    const sids = await r.smembers(key)
    await r.del(key, ...sids.map(sessionKey))
  } catch (err) {
    log?.warn(`session cache invalidation failed for user ${userId}: ${(err as Error).message}`)
  }
}
