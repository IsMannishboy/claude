import { Redis } from 'ioredis'

import { sessionKey, userSessionsKey } from '@marketplace/contracts'

/**
 * apps/api caches Payload sessions in Redis (keys: @marketplace/contracts sessions.ts).
 * web only invalidates them when a user logs out, changes (role, password, email)
 * or is deleted, so api never serves stale sessions.
 * Payload's own users_sessions table stays the source of truth.
 */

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
