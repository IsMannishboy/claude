import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { CATEGORIES, SEED_DOMAIN } from './data'

/**
 * Remove ONLY seed data: everything owned by @seed.local accounts, plus seed
 * categories that no real product uses. Real users, their products and orders
 * are never touched.
 */
export async function resetSeed(payload: Payload) {
  const log = (msg: string) => payload.logger.info(`[seed:reset] ${msg}`)
  const users = await payload.find({
    collection: 'users',
    where: { email: { like: `@${SEED_DOMAIN}` } },
    limit: 1000,
    depth: 0,
  })
  const ids = users.docs.map((u) => u.id)
  if (ids.length === 0) {
    log('no seed data found')
    return
  }

  // Orders and carts live in apps/api's "app" schema. This dev-only tool removes
  // the rows of seed accounts directly (api has no bulk-delete endpoint).
  const idList = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )
  const res = await payload.db.drizzle.execute(sql`
    WITH o AS (DELETE FROM "app"."orders" WHERE "buyer_id" IN (${idList}) OR "seller_id" IN (${idList}) RETURNING 1),
         c AS (DELETE FROM "app"."carts" WHERE "user_id" IN (${idList}) RETURNING 1)
    SELECT (SELECT count(*) FROM o) AS orders, (SELECT count(*) FROM c) AS carts`)
  log(`app: ${JSON.stringify(res.rows[0])}`)

  // Through Payload, so files of media are deleted from disk too.
  const products = await payload.delete({ collection: 'products', where: { seller: { in: ids } } })
  const media = await payload.delete({ collection: 'media', where: { owner: { in: ids } } })
  log(`products: ${products.docs.length}, media: ${media.docs.length}`)

  // Seed categories go away only if no non-seed product uses them.
  let removedCategories = 0
  for (const def of CATEGORIES) {
    const cat = (
      await payload.find({
        collection: 'categories',
        where: { slug: { equals: def.slug } },
        limit: 1,
      })
    ).docs[0]
    if (!cat) continue
    const used = await payload.count({
      collection: 'products',
      where: { category: { equals: cat.id } },
    })
    if (used.totalDocs === 0) {
      await payload.delete({ collection: 'categories', id: cat.id })
      removedCategories++
    }
  }

  // afterDelete hooks also drop their cached sessions in Redis.
  const deleted = await payload.delete({ collection: 'users', where: { id: { in: ids } } })
  log(`categories: ${removedCategories}, users: ${deleted.docs.length}`)
}
