/**
 * Seed entry point, run with `payload run` (loads .env and the Payload config):
 *
 *   pnpm --filter web seed            catalog + orders (idempotent)
 *   pnpm --filter web seed catalog    users, categories, products, images
 *   pnpm --filter web seed orders     orders via the running stack (WEB_URL)
 *   pnpm --filter web seed reset      delete only seed data
 *
 * In Docker: docker compose --profile seed run --rm seed [catalog|orders|reset]
 *
 * Env: SEED_PRODUCTS (default 120), SEED_RANDOM (default 42), WEB_URL (default http://localhost:3000)
 */
import { getPayload } from 'payload'

import config from '@/payload.config'
import { seedCatalog } from './catalog'
import { SEED_DOMAIN, SEED_PASSWORD } from './data'
import { seedOrders } from './orders'
import { resetSeed } from './reset'

const mode = (process.argv.slice(2).find((a) => !a.startsWith('-') && !a.endsWith('.ts')) ??
  'all') as 'all' | 'catalog' | 'orders' | 'reset'

const products = Number(process.env.SEED_PRODUCTS ?? 120)
const seed = Number(process.env.SEED_RANDOM ?? 42)
const webUrl = process.env.WEB_URL ?? 'http://localhost:3000'

async function main() {
  if (!['all', 'catalog', 'orders', 'reset'].includes(mode)) {
    throw new Error(`unknown mode "${mode}" (all | catalog | orders | reset)`)
  }
  const payload = await getPayload({ config })
  const started = Date.now()

  if (mode === 'reset') {
    await resetSeed(payload)
  } else {
    if (mode !== 'orders') await seedCatalog(payload, { products, seed })
    if (mode !== 'catalog') await seedOrders({ webUrl, seed })
    payload.logger.info(
      `[seed] accounts: admin@${SEED_DOMAIN}, seller1..5@${SEED_DOMAIN}, buyer1..12@${SEED_DOMAIN} / ${SEED_PASSWORD}`,
    )
  }
  payload.logger.info(`[seed] ${mode} done in ${((Date.now() - started) / 1000).toFixed(1)}s`)
}

// Top-level await: `payload run` exits as soon as this module finishes loading.
try {
  await main()
  process.exit(0)
} catch (err) {
  console.error(err)
  process.exit(1)
}
