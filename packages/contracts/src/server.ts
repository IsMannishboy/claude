import { createHash, timingSafeEqual } from 'node:crypto'

/** Header that carries the service-to-service token (api -> web internal endpoints). */
export const INTERNAL_TOKEN_HEADER = 'x-internal-token'

/**
 * Token for internal calls between apps/api and apps/web, derived from the
 * shared PAYLOAD_SECRET so no extra secret has to be configured.
 */
export const internalToken = (secret: string): string =>
  createHash('sha256').update(`${secret}:internal-api`).digest('hex')

/** Constant-time check of a received internal token. */
export function verifyInternalToken(secret: string | undefined, given: string | null | undefined): boolean {
  if (!secret || !given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(internalToken(secret))
  return a.length === b.length && timingSafeEqual(a, b)
}
