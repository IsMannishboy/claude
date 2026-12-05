/** Shared by server and client code: shapes and helpers for apps/api responses. */

// ---- shapes returned by apps/api (src/cart, src/orders) ----

export type ProductInfo = {
  id: number
  title: string
  slug: string
  price: number
  stock: number
  sellerId: number
  imageUrl: string | null
}

export type CartLine = {
  productId: number
  quantity: number
  product: ProductInfo | null
  available: boolean
  lineTotal: number
}

export type CartView = { items: CartLine[]; count: number; total: number }

export type OrderStatus = 'new' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled'

export type Order = {
  id: number
  buyerId: number
  sellerId: number
  status: OrderStatus
  total: number
  contactName: string
  phone: string
  address: string
  comment: string | null
  createdAt: string
  items: { id: number; productId: number; title: string; slug: string; price: number; quantity: number }[]
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'Новый',
  confirmed: 'Подтверждён',
  shipped: 'Отправлен',
  delivered: 'Доставлен',
  cancelled: 'Отменён',
}

/** Must mirror NEXT in apps/api src/orders/orders.service.ts. */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

/** Error text from an api JSON error body. */
export async function apiError(res: Response, fallback = 'Что-то пошло не так'): Promise<string> {
  try {
    const body = (await res.json()) as { message?: unknown; errors?: { message: string }[] }
    if (body.errors?.length) return body.errors.map((e) => e.message).join('; ')
    if (typeof body.message === 'string') return body.message
  } catch {}
  return fallback
}
