import { headers as getHeaders } from 'next/headers'
import { getPayload } from 'payload'

import config from '@/payload.config'
import type { User } from '@/payload-types'

/** Payload instance + the logged-in user (from the payload-token cookie), for server components. */
export async function getPayloadAndUser() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await getHeaders() })
  return { payload, user: (user as User | null) ?? null }
}
