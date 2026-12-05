import type { Payload } from 'payload'

import type { Category, Media, User } from '@/payload-types'
import {
  CATEGORIES,
  EDGE_PRODUCTS,
  SEED_ADMIN,
  SEED_BUYERS,
  SEED_PASSWORD,
  SEED_SELLERS,
  type CategoryDef,
  type SeedUser,
} from './data'
import { productImage } from './images'
import { createRandom, slugify, type Random } from './random'

type Lexical = NonNullable<import('@/payload-types').Product['description']>

const paragraph = (text: string) => ({
  type: 'paragraph',
  version: 1,
  direction: 'ltr' as const,
  format: '' as const,
  indent: 0,
  textFormat: 0,
  textStyle: '',
  children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }],
})

const richText = (paragraphs: string[]): Lexical =>
  ({
    root: {
      type: 'root',
      version: 1,
      direction: 'ltr',
      format: '',
      indent: 0,
      children: paragraphs.map(paragraph),
    },
  }) as Lexical

async function upsertUser(payload: Payload, u: SeedUser): Promise<User> {
  const found = await payload.find({
    collection: 'users',
    where: { email: { equals: u.email } },
    limit: 1,
  })
  if (found.docs[0]) return found.docs[0]
  return payload.create({
    collection: 'users',
    data: { email: u.email, password: SEED_PASSWORD, name: u.name, role: u.role },
  })
}

async function upsertCategory(payload: Payload, def: CategoryDef): Promise<Category> {
  const found = await payload.find({
    collection: 'categories',
    where: { slug: { equals: def.slug } },
    limit: 1,
  })
  if (found.docs[0]) return found.docs[0]
  return payload.create({ collection: 'categories', data: { name: def.name, slug: def.slug } })
}

async function uploadImages(
  payload: Payload,
  owner: User,
  title: string,
  slug: string,
  hue: number,
  count: number,
): Promise<number[]> {
  const ids: number[] = []
  for (let v = 0; v < count; v++) {
    const data = await productImage(title, hue, v)
    const media: Media = await payload.create({
      collection: 'media',
      data: { alt: count > 1 ? `${title} — фото ${v + 1}` : title, owner: owner.id },
      file: {
        data,
        mimetype: 'image/jpeg',
        name: `${slug}${v ? `-${v + 1}` : ''}.jpg`,
        size: data.length,
      },
    })
    ids.push(media.id)
  }
  return ids
}

function makeProduct(def: CategoryDef, rnd: Random) {
  const title = [rnd.pick(def.kinds), rnd.pick(def.names), rnd.pick(def.suffixes)]
    .filter(Boolean)
    .join(' ')
  // Prices end in 90 roubles like real shops; stored in kopecks.
  const roubles = Math.max(
    def.price[0],
    Math.round(rnd.int(def.price[0], def.price[1]) / 100) * 100 - 10,
  )
  // ~15% of regular products are sold out, to make "Нет в наличии" common enough to notice.
  const stock = rnd.chance(0.15) ? 0 : rnd.int(Math.max(1, def.stock[0]), def.stock[1])
  const facts = rnd.sample(def.facts, rnd.int(2, 3))
  return {
    title,
    price: roubles * 100,
    stock,
    description: richText([
      `${title}. ${facts.join(' ')}`,
      rnd.pick(['Доставка 1–3 дня.', 'Самовывоз из магазина.', 'Есть в наличии на складе.']),
    ]),
  }
}

export type CatalogResult = { created: number; skipped: boolean }

/**
 * Users, categories, products (regular + edge cases) with generated images.
 * Idempotent: users/categories are upserted; products are created only once
 * (skipped when seed sellers already own products).
 */
export async function seedCatalog(
  payload: Payload,
  { products: count, seed }: { products: number; seed: number },
): Promise<CatalogResult> {
  const log = (msg: string) => payload.logger.info(`[seed] ${msg}`)
  const rnd = createRandom(seed)

  await upsertUser(payload, SEED_ADMIN)
  const sellers: User[] = []
  for (const s of SEED_SELLERS) sellers.push(await upsertUser(payload, s))
  for (const b of SEED_BUYERS) await upsertUser(payload, b)
  log(
    `users: 1 admin, ${sellers.length} sellers, ${SEED_BUYERS.length} buyers (password: ${SEED_PASSWORD})`,
  )

  const categories = new Map<string, Category>()
  for (const def of CATEGORIES) categories.set(def.slug, await upsertCategory(payload, def))
  log(`categories: ${categories.size}`)

  const existing = await payload.count({
    collection: 'products',
    where: { seller: { in: sellers.map((s) => s.id) } },
  })
  if (existing.totalDocs > 0) {
    log(
      `products already seeded (${existing.totalDocs}), skipping. Use "seed reset" to start over.`,
    )
    return { created: 0, skipped: true }
  }

  const usedSlugs = new Set<string>()
  const uniqueSlug = (title: string) => {
    const base = slugify(title) || 'product'
    let slug = base
    for (let i = 2; usedSlugs.has(slug); i++) slug = `${base}-${i}`
    usedSlugs.add(slug)
    return slug
  }

  let created = 0
  for (let i = 0; i < count; i++) {
    const def = CATEGORIES[i % CATEGORIES.length]
    const seller = sellers[rnd.pick(def.sellers)]
    const p = makeProduct(def, rnd)
    const slug = uniqueSlug(p.title)
    const images = await uploadImages(payload, seller, p.title, slug, def.hue, 1)
    await payload.create({
      collection: 'products',
      data: {
        ...p,
        slug,
        category: categories.get(def.slug)!.id,
        seller: seller.id,
        images,
        active: true,
      },
    })
    created++
    if (created % 25 === 0) log(`products: ${created}/${count}`)
  }

  for (const e of EDGE_PRODUCTS) {
    const def = CATEGORIES.find((c) => c.slug === e.category)!
    const seller = sellers[e.seller]
    const slug = uniqueSlug(`edge ${e.key}`)
    const images = await uploadImages(payload, seller, e.title, slug, def.hue, e.images)
    await payload.create({
      collection: 'products',
      data: {
        title: e.title,
        slug,
        price: e.price,
        stock: e.stock,
        active: e.active ?? true,
        category: categories.get(e.category)!.id,
        seller: seller.id,
        images,
        description: richText([e.note, 'Тестовый товар из набора пограничных случаев (seed).']),
      },
    })
    created++
  }
  log(`products: ${created} created (${count} regular + ${EDGE_PRODUCTS.length} edge cases)`)
  return { created, skipped: false }
}
