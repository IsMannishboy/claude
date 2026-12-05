// @vitest-environment node
// (jsdom breaks binary file-type detection used by Payload uploads)
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Category, Product, User } from '@/payload-types'

// Runs against the local dev database (pnpm infra:up + pnpm migrate).
// Every document created here is tagged with a unique suffix and removed in afterAll.
const tag = `test-${Date.now()}`

let payload: Payload
let admin: User
let sellerA: User
let sellerB: User
let buyer: User
let category: Category
let activeProduct: Product
let draftProduct: Product

const as = (user: User) => ({ user: { ...user, collection: 'users' as const }, overrideAccess: false })

const makeUser = (role: User['role']) =>
  payload.create({
    collection: 'users',
    data: { email: `${role}-${Math.random().toString(36).slice(2)}@${tag}.local`, password: 'test1234', role },
  })

describe('access control', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    admin = await makeUser('admin')
    sellerA = await makeUser('seller')
    sellerB = await makeUser('seller')
    buyer = await makeUser('buyer')
    category = await payload.create({
      collection: 'categories',
      data: { name: 'Test', slug: `cat-${tag}` },
    })
    activeProduct = await payload.create({
      collection: 'products',
      data: { title: 'Active', slug: `active-${tag}`, price: 1000, stock: 1, seller: sellerA.id, active: true },
    })
    draftProduct = await payload.create({
      collection: 'products',
      data: { title: 'Draft', slug: `draft-${tag}`, price: 1000, stock: 1, seller: sellerA.id, active: false },
    })
  })

  afterAll(async () => {
    if (!payload) return
    await payload.delete({ collection: 'products', where: { slug: { like: tag } } })
    await payload.delete({ collection: 'categories', where: { slug: { like: tag } } })
    await payload.delete({ collection: 'users', where: { email: { like: tag } } })
  })

  const visibleSlugs = async (opts: object) => {
    const res = await payload.find({ collection: 'products', where: { slug: { like: tag } }, ...opts })
    return res.docs.map((d) => d.slug).sort()
  }

  it('guests and buyers see only active products', async () => {
    expect(await visibleSlugs({ overrideAccess: false })).toEqual([`active-${tag}`])
    expect(await visibleSlugs(as(buyer))).toEqual([`active-${tag}`])
  })

  it('sellers see active products plus their own drafts', async () => {
    expect(await visibleSlugs(as(sellerA))).toEqual([`active-${tag}`, `draft-${tag}`])
    expect(await visibleSlugs(as(sellerB))).toEqual([`active-${tag}`])
  })

  it('admins see everything', async () => {
    expect(await visibleSlugs(as(admin))).toEqual([`active-${tag}`, `draft-${tag}`])
  })

  it('a seller always becomes the owner of a product they create', async () => {
    const p = await payload.create({
      collection: 'products',
      data: { title: 'Mine', slug: `mine-${tag}`, price: 500, stock: 2, seller: sellerA.id, category: category.id },
      ...as(sellerB),
    })
    const sellerId = typeof p.seller === 'object' ? p.seller.id : p.seller
    expect(sellerId).toBe(sellerB.id)
  })

  it('an admin owns a product they create unless they pick a seller', async () => {
    const own = await payload.create({
      collection: 'products',
      data: { title: 'Admin', slug: `admin-${tag}`, price: 100, stock: 1 } as never,
      ...as(admin),
    })
    const picked = await payload.create({
      collection: 'products',
      data: { title: 'For A', slug: `for-a-${tag}`, price: 100, stock: 1, seller: sellerA.id },
      ...as(admin),
    })
    const idOf = (v: Product['seller']) => (typeof v === 'object' ? v.id : v)
    expect(idOf(own.seller)).toBe(admin.id)
    expect(idOf(picked.seller)).toBe(sellerA.id)
  })

  it('an admin can upload media without choosing an owner', async () => {
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#f00' },
    })
      .png()
      .toBuffer()
    const media = await payload.create({
      collection: 'media',
      data: { alt: tag } as never,
      file: { data: png, mimetype: 'image/png', name: `${tag}.png`, size: png.length },
      ...as(admin),
    })
    const ownerId = typeof media.owner === 'object' ? media.owner.id : media.owner
    expect(ownerId).toBe(admin.id)
    await payload.delete({ collection: 'media', id: media.id })
  })

  it("a seller cannot edit or delete another seller's product", async () => {
    await expect(
      payload.update({ collection: 'products', id: activeProduct.id, data: { price: 1 }, ...as(sellerB) }),
    ).rejects.toThrow()
    await expect(payload.delete({ collection: 'products', id: draftProduct.id, ...as(sellerB) })).rejects.toThrow()
  })

  it('a seller can edit their own product', async () => {
    const p = await payload.update({
      collection: 'products',
      id: activeProduct.id,
      data: { price: 2000 },
      ...as(sellerA),
    })
    expect(p.price).toBe(2000)
  })

  it('buyers cannot create products or categories', async () => {
    await expect(
      payload.create({
        collection: 'products',
        data: { title: 'X', slug: `x-${tag}`, price: 1, stock: 1, seller: buyer.id },
        ...as(buyer),
      }),
    ).rejects.toThrow()
    await expect(
      payload.create({ collection: 'categories', data: { name: 'X', slug: `x-${tag}` }, ...as(buyer) }),
    ).rejects.toThrow()
  })

  it('self-registration cannot grant a role: it is always buyer', async () => {
    const u = await payload.create({
      collection: 'users',
      data: { email: `self@${tag}.local`, password: 'test1234', role: 'admin' },
      overrideAccess: false,
    })
    expect(u.role).toBe('buyer')
  })

  it('a user cannot promote themselves', async () => {
    const u = await payload.update({
      collection: 'users',
      id: buyer.id,
      data: { role: 'admin' },
      ...as(buyer),
    })
    expect(u.role).toBe('buyer')
  })

  it('price must be a whole number of kopecks', async () => {
    await expect(
      payload.create({
        collection: 'products',
        data: { title: 'Frac', slug: `frac-${tag}`, price: 10.5, stock: 1, seller: sellerA.id },
      }),
    ).rejects.toThrow()
  })
})
