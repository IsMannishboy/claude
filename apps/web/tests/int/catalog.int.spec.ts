// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getCatalog, getProductBySlug, PAGE_SIZE, sellerName } from '@/lib/catalog'
import { formatPrice } from '@/lib/money'
import config from '@/payload.config'
import type { Category, User } from '@/payload-types'

const tag = `cat${Date.now()}`
let payload: Payload
let seller: User
let phones: Category
let laptops: Category

describe('storefront catalog', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    seller = await payload.create({
      collection: 'users',
      data: { email: `s@${tag}.local`, password: 'test1234', role: 'seller', name: 'Shop One' },
    })
    phones = await payload.create({ collection: 'categories', data: { name: 'Phones', slug: `phones-${tag}` } })
    laptops = await payload.create({ collection: 'categories', data: { name: 'Laptops', slug: `laptops-${tag}` } })
    const mk = (title: string, category: Category, active = true) =>
      payload.create({
        collection: 'products',
        data: {
          title: `${title} ${tag}`,
          slug: `${title.toLowerCase().replace(/\s+/g, '-')}-${tag}`,
          price: 100000,
          stock: 3,
          category: category.id,
          seller: seller.id,
          active,
        },
      })
    await mk('Phone Alpha', phones)
    await mk('Phone Beta', phones)
    await mk('Phone Draft', phones, false)
    await mk('Laptop Gamma', laptops)
    // Enough extra phones to need a second page.
    for (let i = 0; i < PAGE_SIZE; i++) await mk(`Filler ${i}`, phones)
  })

  afterAll(async () => {
    await payload.delete({ collection: 'products', where: { slug: { like: tag } } })
    await payload.delete({ collection: 'categories', where: { slug: { like: tag } } })
    await payload.delete({ collection: 'users', where: { email: { like: tag } } })
  })

  const titles = (docs: { title: string }[]) => docs.map((d) => d.title.replace(` ${tag}`, '')).sort()

  it('filters by category and hides inactive products', async () => {
    const { products, category } = await getCatalog(payload, null, { category: laptops.slug })
    expect(category?.id).toBe(laptops.id)
    expect(titles(products.docs)).toEqual(['Laptop Gamma'])
  })

  it('searches by title (case-insensitive) within our test data', async () => {
    const { products } = await getCatalog(payload, null, { q: `phone b` })
    expect(titles(products.docs.filter((d) => d.slug.endsWith(tag)))).toEqual(['Phone Beta'])
  })

  it('hides drafts on the storefront even for their own seller', async () => {
    const { products } = await getCatalog(payload, seller, { q: `Draft ${tag}` })
    expect(products.docs).toHaveLength(0)
    expect(await getProductBySlug(payload, seller, `phone-draft-${tag}`)).toBeNull()
  })

  it('an unknown category returns nothing, not everything', async () => {
    const { products, category } = await getCatalog(payload, null, { category: `nope-${tag}` })
    expect(category).toBeNull()
    expect(products.docs).toHaveLength(0)
  })

  it('paginates', async () => {
    const first = await getCatalog(payload, null, { category: phones.slug })
    const second = await getCatalog(payload, null, { category: phones.slug, page: 2 })
    // 2 active phones + PAGE_SIZE fillers
    expect(first.products.totalDocs).toBe(PAGE_SIZE + 2)
    expect(first.products.docs).toHaveLength(PAGE_SIZE)
    expect(second.products.docs).toHaveLength(2)
  })

  it('finds an active product by slug with its category populated', async () => {
    const p = await getProductBySlug(payload, null, `phone-alpha-${tag}`)
    expect(p?.title).toBe(`Phone Alpha ${tag}`)
    expect(typeof p?.category === 'object' && p.category?.slug).toBe(phones.slug)
  })

  it("never exposes the seller's email to guests", async () => {
    const p = await getProductBySlug(payload, null, `phone-alpha-${tag}`)
    expect(JSON.stringify(p)).not.toContain(`s@${tag}.local`)
    expect(sellerName(p!)).toBeNull()
  })

  it('formats kopecks as roubles', () => {
    const nbsp = (s: string) => s.replace(/\s/g, ' ')
    expect(nbsp(formatPrice(199900))).toBe('1 999 ₽')
    expect(nbsp(formatPrice(199950))).toBe('1 999,50 ₽')
    expect(nbsp(formatPrice(199905))).toBe('1 999,05 ₽')
    expect(nbsp(formatPrice(0))).toBe('0 ₽')
  })
})
