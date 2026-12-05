import type { Payload, Where } from 'payload'

import type { Category, Media, Product, User } from '@/payload-types'

export const PAGE_SIZE = 12

export type CatalogQuery = {
  /** Free-text search in the product title. */
  q?: string
  /** Category slug. */
  category?: string
  page?: number
}

/**
 * Everything here goes through Payload's access control (overrideAccess: false)
 * as the current user, so the storefront can never show more than the REST API would:
 * guests/buyers see active products only, sellers also their drafts, admins everything.
 * The storefront additionally hides inactive products for everyone (it is a shop window).
 */
export async function getCatalog(payload: Payload, user: User | null, query: CatalogQuery) {
  const and: Where[] = [{ active: { equals: true } }]

  const q = query.q?.trim()
  if (q) and.push({ title: { like: q } })

  let category: Category | null = null
  if (query.category) {
    category = await getCategoryBySlug(payload, query.category)
    // Unknown category -> empty result rather than "everything".
    and.push(category ? { category: { equals: category.id } } : { id: { equals: -1 } })
  }

  const products = await payload.find({
    collection: 'products',
    where: { and },
    page: Math.max(1, query.page ?? 1),
    limit: PAGE_SIZE,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: false,
    user,
  })

  return { products, category }
}

export async function getCategories(payload: Payload): Promise<Category[]> {
  const res = await payload.find({
    collection: 'categories',
    sort: 'name',
    limit: 100,
    depth: 0,
    overrideAccess: false,
  })
  return res.docs
}

export async function getCategoryBySlug(payload: Payload, slug: string) {
  const res = await payload.find({
    collection: 'categories',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
  })
  return res.docs[0] ?? null
}

export async function getProductBySlug(payload: Payload, user: User | null, slug: string) {
  const res = await payload.find({
    collection: 'products',
    where: { and: [{ slug: { equals: slug } }, { active: { equals: true } }] },
    limit: 1,
    depth: 1,
    overrideAccess: false,
    user,
  })
  return res.docs[0] ?? null
}

/** Populated relations come back as objects at depth >= 1; ids otherwise. */
export const asDoc = <T extends { id: number }>(v: number | T | null | undefined): T | null =>
  v && typeof v === 'object' ? v : null

export const productImages = (p: Product): Media[] =>
  (p.images ?? []).map((m) => asDoc<Media>(m)).filter((m): m is Media => m !== null)

/** Seller's public display name: never expose the email on the storefront. */
export const sellerName = (p: Product): string | null => {
  const seller = asDoc<User>(p.seller)
  return seller?.name || null
}
