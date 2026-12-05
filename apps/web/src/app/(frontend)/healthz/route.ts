import { getPayload } from 'payload'

import config from '@/payload.config'

export const dynamic = 'force-dynamic'

/**
 * Liveness/readiness probe for Docker. The first call also initialises Payload,
 * which applies pending migrations in production.
 */
export async function GET() {
  try {
    const payload = await getPayload({ config })
    await payload.count({ collection: 'users', overrideAccess: true })
    return Response.json({ status: 'ok' })
  } catch {
    return Response.json({ status: 'error' }, { status: 503 })
  }
}
