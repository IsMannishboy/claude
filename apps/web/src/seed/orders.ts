import { SEED_BUYERS, SEED_PASSWORD, SEED_SELLERS } from './data'
import { createRandom } from './random'

/**
 * Orders are seeded through the real HTTP API (web -> api), exactly like buyers
 * and sellers would do it: login, cart, checkout, status changes. So stock is
 * taken and returned by the real logic, and every order is consistent.
 * Requires the running stack (web + api).
 */

type Order = { id: number; sellerId: number; status: string }
type PlacedOrder = Order & { buyerToken: string }

const STREETS = [
  'ул. Ленина',
  'пр. Мира',
  'ул. Садовая',
  'ул. Гагарина',
  'Невский пр.',
  'ул. Пушкина',
  'ул. Лесная',
]
const CITIES = ['Москва', 'Санкт-Петербург', 'Казань', 'Новосибирск', 'Екатеринбург', 'Самара']
const COMMENTS = [
  null,
  null,
  null,
  'Позвоните за час',
  'Оставить у двери',
  'Домофон не работает',
  'Подарок, без чека',
]

export type OrdersResult = {
  orders: number
  skippedBuyers: number
  abandonedCarts: number
  statuses: Record<string, number>
}

export async function seedOrders({
  webUrl,
  seed,
}: {
  webUrl: string
  seed: number
}): Promise<OrdersResult> {
  const rnd = createRandom(seed + 1)
  const log = (msg: string) => console.log(`[seed] ${msg}`)

  async function call<T>(
    method: string,
    path: string,
    token?: string,
    body?: unknown,
  ): Promise<{ status: number; data: T }> {
    const res = await fetch(new URL(path, webUrl), {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `JWT ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const text = await res.text()
    return { status: res.status, data: (text ? JSON.parse(text) : null) as T }
  }

  async function login(email: string): Promise<string> {
    const res = await call<{ token?: string }>('POST', '/api/users/login', undefined, {
      email,
      password: SEED_PASSWORD,
    })
    if (!res.data?.token) throw new Error(`seed login failed for ${email}: ${res.status}`)
    return res.data.token
  }

  const health = await call<{ status: string }>('GET', '/v1/health').catch(() => null)
  if (health?.data?.status !== 'ok') {
    throw new Error(`api is not reachable through ${webUrl}/v1/health — start the stack first`)
  }

  // Products of seed sellers that are for sale (public list = active only).
  const sellerTokens = new Map<string, string>()
  const sellerIdByEmail = new Map<string, number>()
  for (const s of SEED_SELLERS) {
    const token = await login(s.email)
    sellerTokens.set(s.email, token)
    const me = await call<{ user: { id: number } }>('GET', '/api/users/me', token)
    sellerIdByEmail.set(s.email, me.data.user.id)
  }
  const sellerIds = [...sellerIdByEmail.values()]
  const products = (
    await call<{ docs: { id: number; stock: number }[] }>(
      'GET',
      `/api/products?limit=1000&depth=0&where[seller][in]=${sellerIds.join(',')}&where[stock][greater_than]=0`,
    )
  ).data.docs
  if (products.length === 0)
    throw new Error('no seed products for sale — run the catalog seed first')

  // Idempotent: if any seed buyer already has orders, the order seed ran before.
  const buyerTokens: string[] = []
  for (const buyer of SEED_BUYERS) buyerTokens.push(await login(buyer.email))
  for (const token of buyerTokens) {
    if ((await call<Order[]>('GET', '/v1/orders', token)).data.length > 0) {
      log('orders already seeded, skipping. Use "seed reset" to start over.')
      return { orders: 0, skippedBuyers: SEED_BUYERS.length, abandonedCarts: 0, statuses: {} }
    }
  }

  const created: PlacedOrder[] = []
  let abandonedCarts = 0

  for (const [i, buyer] of SEED_BUYERS.entries()) {
    const token = buyerTokens[i]
    await call('DELETE', '/v1/cart', token)

    const checkouts = rnd.int(0, 3)
    for (let c = 0; c < checkouts; c++) {
      for (const p of rnd.sample(products, rnd.int(1, 4))) {
        await call('POST', '/v1/cart/items', token, {
          productId: p.id,
          quantity: rnd.chance(0.75) ? 1 : rnd.int(2, 3),
        })
      }
      const res = await call<Order[]>('POST', '/v1/orders', token, {
        contactName: buyer.name,
        phone: `+7 9${rnd.int(10, 99)} ${rnd.int(100, 999)}-${rnd.int(10, 99)}-${rnd.int(10, 99)}`,
        address: `${rnd.pick(CITIES)}, ${rnd.pick(STREETS)}, д. ${rnd.int(1, 120)}, кв. ${rnd.int(1, 300)}`,
        comment: rnd.pick(COMMENTS),
      })
      if (res.status === 201) created.push(...res.data.map((o) => ({ ...o, buyerToken: token })))
      else await call('DELETE', '/v1/cart', token) // e.g. someone bought the last unit
    }

    // A few buyers leave items in the cart (abandoned carts).
    if (i % 4 === 3) {
      for (const p of rnd.sample(products, rnd.int(1, 3))) {
        await call('POST', '/v1/cart/items', token, { productId: p.id, quantity: 1 })
      }
      abandonedCarts++
    }
  }

  // Move orders through their lifecycle, the way sellers and buyers would.
  const tokenBySellerId = new Map(
    [...sellerIdByEmail].map(([email, id]) => [id, sellerTokens.get(email)!]),
  )
  const statuses: Record<string, number> = {}
  for (const o of created) {
    const seller = tokenBySellerId.get(o.sellerId)!
    const roll = rnd.next()
    const path =
      roll < 0.25
        ? []
        : roll < 0.45
          ? ['confirmed']
          : roll < 0.6
            ? ['confirmed', 'shipped']
            : roll < 0.85
              ? ['confirmed', 'shipped', 'delivered']
              : roll < 0.92
                ? ['buyer-cancel']
                : ['confirmed', 'cancelled']
    let status = 'new'
    for (const step of path) {
      const res =
        step === 'buyer-cancel'
          ? await call<Order>('POST', `/v1/orders/${o.id}/cancel`, o.buyerToken)
          : await call<Order>('PATCH', `/v1/orders/${o.id}/status`, seller, { status: step })
      if (res.status >= 300)
        throw new Error(`order ${o.id}: ${step} -> ${res.status} ${JSON.stringify(res.data)}`)
      status = res.data.status
    }
    statuses[status] = (statuses[status] ?? 0) + 1
  }

  log(
    `orders: ${created.length} created, statuses ${JSON.stringify(statuses)}; abandoned carts: ${abandonedCarts}; `,
  )
  return { orders: created.length, skippedBuyers: 0, abandonedCarts, statuses }
}
