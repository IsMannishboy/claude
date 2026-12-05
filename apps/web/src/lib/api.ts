import 'server-only'
import { cookies } from 'next/headers'

export * from './apiShared'

/**
 * Server-side calls from Next.js to apps/api, forwarding the visitor's cookies
 * (payload-token for the user, cart_id for a guest cart).
 * Browser code calls the same endpoints via relative /v1/* (rewritten to api).
 */
export async function apiGet<T>(path: string): Promise<T | null> {
  const base = process.env.API_INTERNAL_URL || 'http://localhost:4000'
  const cookieHeader = (await cookies()).toString()
  try {
    const res = await fetch(new URL(path, base), {
      headers: cookieHeader ? { cookie: cookieHeader } : {},
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    // api down: render the page without cart/order data rather than failing.
    return null
  }
}
