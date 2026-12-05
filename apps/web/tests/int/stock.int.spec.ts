// @vitest-environment node
import { internalToken } from '@marketplace/contracts/server'
import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { stockEndpoints } from '@/endpoints/stock'
import config from '@/payload.config'
import type { Product, User } from '@/payload-types'

const tag = `stock${Date.now()}`
const [reserve, release] = stockEndpoints

let payload: Payload
let seller: User
let a: Product
let b: Product
let inactive: Product

/** Call an endpoint handler the way Payload would. */
async function call(
  endpoint: (typeof stockEndpoints)[number],
  body: unknown,
  token: string | null = internalToken(process.env.PAYLOAD_SECRET!),
) {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (token) headers.set('x-internal-token', token)
  const req = { payload, headers, json: async () => body } as unknown as PayloadRequest
  const res = await endpoint.handler(req)
  return { status: res.status, body: await res.json() }
}

const stockOf = async (p: Product) =>
  (await payload.findByID({ collection: 'products', id: p.id })).stock

describe('internal stock endpoints', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    seller = await payload.create({
      collection: 'users',
      data: { email: `s@${tag}.local`, password: 'test1234', role: 'seller' },
    })
    const mk = (slug: string, stock: number, active = true) =>
      payload.create({
        collection: 'products',
        data: {
          title: slug,
          slug: `${slug}-${tag}`,
          price: 12345,
          stock,
          seller: seller.id,
          active,
        },
      })
    a = await mk('a', 5)
    b = await mk('b', 1)
    inactive = await mk('off', 10, false)
  })

  afterAll(async () => {
    await payload.delete({ collection: 'products', where: { slug: { like: tag } } })
    await payload.delete({ collection: 'users', where: { email: { like: tag } } })
  })

  it('rejects calls without the internal token', async () => {
    expect((await call(reserve, { items: [{ productId: a.id, quantity: 1 }] }, null)).status).toBe(
      403,
    )
    expect(
      (await call(reserve, { items: [{ productId: a.id, quantity: 1 }] }, 'wrong')).status,
    ).toBe(403)
    expect(await stockOf(a)).toBe(5)
  })

  it('validates the body', async () => {
    expect((await call(reserve, { items: [] })).status).toBe(400)
    expect((await call(reserve, { items: [{ productId: a.id, quantity: 0 }] })).status).toBe(400)
    expect((await call(reserve, { items: [{ productId: a.id, quantity: 1.5 }] })).status).toBe(400)
    expect(
      (
        await call(reserve, {
          items: [
            { productId: a.id, quantity: 1 },
            { productId: a.id, quantity: 1 },
          ],
        })
      ).status,
    ).toBe(400)
  })

  it('reserves stock and returns price/title/seller snapshots', async () => {
    const res = await call(reserve, { items: [{ productId: a.id, quantity: 2 }] })
    expect(res.status).toBe(200)
    expect(res.body.items).toEqual([
      {
        productId: a.id,
        quantity: 2,
        title: 'a',
        slug: `a-${tag}`,
        price: 12345,
        sellerId: seller.id,
      },
    ])
    expect(await stockOf(a)).toBe(3)
  })

  it('is all-or-nothing: one short line rolls back the others', async () => {
    const res = await call(reserve, {
      items: [
        { productId: a.id, quantity: 1 },
        { productId: b.id, quantity: 2 }, // only 1 left
      ],
    })
    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: 'out_of_stock', productId: b.id })
    expect(await stockOf(a)).toBe(3)
    expect(await stockOf(b)).toBe(1)
  })

  it('refuses inactive products', async () => {
    const res = await call(reserve, { items: [{ productId: inactive.id, quantity: 1 }] })
    expect(res.status).toBe(409)
    expect(await stockOf(inactive)).toBe(10)
  })

  it('never sells the last unit twice under concurrency', async () => {
    const attempts = await Promise.all(
      Array.from({ length: 8 }, () => call(reserve, { items: [{ productId: b.id, quantity: 1 }] })),
    )
    expect(attempts.filter((r) => r.status === 200)).toHaveLength(1)
    expect(attempts.filter((r) => r.status === 409)).toHaveLength(7)
    expect(await stockOf(b)).toBe(0)
  })

  it('releases stock back', async () => {
    expect(
      (
        await call(release, {
          items: [
            { productId: b.id, quantity: 1 },
            { productId: a.id, quantity: 2 },
          ],
        })
      ).status,
    ).toBe(200)
    expect(await stockOf(b)).toBe(1)
    expect(await stockOf(a)).toBe(5)
  })
})
