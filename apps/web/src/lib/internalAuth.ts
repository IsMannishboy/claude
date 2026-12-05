import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Service-to-service auth between apps/api and apps/web.
 * Both already share PAYLOAD_SECRET, so the internal token is derived from it
 * (no extra secret to configure). Must match apps/api src/orders/stock.client.ts.
 */
export const internalToken = (secret: string) =>
  createHash('sha256').update(`${secret}:internal-api`).digest('hex')

export function isInternalRequest(headers: Headers): boolean {
  const secret = process.env.PAYLOAD_SECRET
  const given = headers.get('x-internal-token')
  if (!secret || !given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(internalToken(secret))
  return a.length === b.length && timingSafeEqual(a, b)
}
