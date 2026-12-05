// @vitest-environment node
import { sessionKey, userSessionsKey } from '@marketplace/contracts'
import { Redis } from 'ioredis'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

// Needs Postgres + Redis (pnpm infra:up) and REDIS_URL in apps/web/.env.
const tag = `cache-${Date.now()}`

let payload: Payload
let redis: Redis

/** Pretend apps/api cached two sessions for this user. */
async function seedSessions(userId: number) {
  const sids = [`${tag}-a`, `${tag}-b`]
  for (const sid of sids) {
    await redis.set(sessionKey(sid), JSON.stringify({ id: userId }), 'EX', 60)
    await redis.sadd(userSessionsKey(userId), sid)
  }
  return sids
}

async function cachedCount(userId: number, sids: string[]) {
  const keys = await Promise.all(sids.map((s) => redis.exists(sessionKey(s))))
  return keys.reduce((a, b) => a + b, 0) + (await redis.exists(userSessionsKey(userId)))
}

describe('api session cache invalidation', () => {
  beforeAll(async () => {
    if (!process.env.REDIS_URL) throw new Error('REDIS_URL is not set for web tests')
    payload = await getPayload({ config: await config })
    redis = new Redis(process.env.REDIS_URL)
  })

  afterAll(async () => {
    await payload?.delete({ collection: 'users', where: { email: { like: tag } } })
    await redis?.quit()
  })

  it('drops cached sessions when a user is updated (e.g. role change)', async () => {
    const user = await payload.create({
      collection: 'users',
      data: { email: `u1@${tag}.local`, password: 'test1234', role: 'buyer' },
    })
    const sids = await seedSessions(user.id)
    expect(await cachedCount(user.id, sids)).toBe(3)

    await payload.update({ collection: 'users', id: user.id, data: { role: 'seller' } })

    expect(await cachedCount(user.id, sids)).toBe(0)
  })

  it('drops cached sessions when a user is deleted', async () => {
    const user = await payload.create({
      collection: 'users',
      data: { email: `u2@${tag}.local`, password: 'test1234', role: 'buyer' },
    })
    const sids = await seedSessions(user.id)

    await payload.delete({ collection: 'users', id: user.id })

    expect(await cachedCount(user.id, sids)).toBe(0)
  })
})
