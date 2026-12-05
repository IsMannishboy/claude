import { INTERNAL_TOKEN_HEADER, verifyInternalToken } from '@marketplace/contracts/server'
import { sql } from '@payloadcms/db-postgres'
import type { Endpoint, PayloadRequest } from 'payload'

type Line = { productId: number; quantity: number }

export type ReservedLine = {
  productId: number
  quantity: number
  title: string
  slug: string
  /** kopecks, at the moment of reservation */
  price: number
  sellerId: number
}

const MAX_LINES = 100

function parseLines(body: unknown): Line[] | null {
  const items = (body as { items?: unknown })?.items
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_LINES) return null
  const lines: Line[] = []
  const seen = new Set<number>()
  for (const it of items) {
    const { productId, quantity } = (it ?? {}) as Record<string, unknown>
    if (!Number.isInteger(productId) || !Number.isInteger(quantity)) return null
    const id = productId as number
    const qty = quantity as number
    if (qty < 1 || qty > 10_000 || seen.has(id)) return null
    seen.add(id)
    lines.push({ productId: id, quantity: qty })
  }
  // Fixed lock order (by id) so concurrent reservations can't deadlock.
  return lines.sort((a, b) => a.productId - b.productId)
}

class OutOfStock extends Error {
  constructor(readonly productId: number) {
    super(`Product ${productId} is unavailable or out of stock`)
  }
}

const json = (body: unknown, status = 200) => Response.json(body, { status })

async function readLines(req: PayloadRequest): Promise<Line[] | Response> {
  if (!verifyInternalToken(process.env.PAYLOAD_SECRET, req.headers.get(INTERNAL_TOKEN_HEADER))) return json({ error: 'forbidden' }, 403)
  const body = req.json ? await req.json().catch(() => null) : null
  return parseLines(body) ?? json({ error: 'invalid items' }, 400)
}

/**
 * Atomically take stock for all lines or none.
 * `UPDATE ... WHERE stock >= qty` is a row-level compare-and-set, so two buyers
 * can never both get the last unit. Called by apps/api at checkout only.
 */
const reserve: Endpoint = {
  path: '/stock/reserve',
  method: 'post',
  handler: async (req) => {
    const lines = await readLines(req)
    if (lines instanceof Response) return lines
    try {
      const reserved = await req.payload.db.drizzle.transaction(async (tx) => {
        const out: ReservedLine[] = []
        for (const { productId, quantity } of lines) {
          const res = await tx.execute(sql`
            UPDATE "payload"."products"
               SET "stock" = "stock" - ${quantity}, "updated_at" = now()
             WHERE "id" = ${productId} AND "active" = true AND "stock" >= ${quantity}
         RETURNING "id", "title", "slug", "price", "seller_id"`)
          const row = res.rows[0] as
            | { id: number; title: string; slug: string; price: string | number; seller_id: number }
            | undefined
          if (!row) throw new OutOfStock(productId)
          out.push({
            productId: row.id,
            quantity,
            title: row.title,
            slug: row.slug,
            price: Number(row.price),
            sellerId: row.seller_id,
          })
        }
        return out
      })
      return json({ items: reserved })
    } catch (err) {
      if (err instanceof OutOfStock) {
        return json({ error: 'out_of_stock', productId: err.productId }, 409)
      }
      throw err
    }
  },
}

/** Give stock back (order cancelled, or checkout failed after reserving). */
const release: Endpoint = {
  path: '/stock/release',
  method: 'post',
  handler: async (req) => {
    const lines = await readLines(req)
    if (lines instanceof Response) return lines
    await req.payload.db.drizzle.transaction(async (tx) => {
      for (const { productId, quantity } of lines) {
        // A deleted product simply matches nothing.
        await tx.execute(sql`
          UPDATE "payload"."products"
             SET "stock" = "stock" + ${quantity}, "updated_at" = now()
           WHERE "id" = ${productId}`)
      }
    })
    return json({ ok: true })
  },
}

export const stockEndpoints: Endpoint[] = [reserve, release]
