import type { OrderStatus } from './orders.js'

/**
 * JSON shapes of apps/api responses, as the browser / web server receives them.
 * api builds its responses from these types, so a change here is a compile
 * error on both sides instead of a silent mismatch.
 */

/** Public product data api reads from Payload. Money is integer kopecks. */
export interface ProductInfo {
  id: number
  title: string
  slug: string
  price: number
  stock: number
  sellerId: number
  imageUrl: string | null
}

export interface CartLine {
  productId: number
  quantity: number
  /** null when the product was deleted or deactivated */
  product: ProductInfo | null
  /** false: cannot be ordered as is (gone, or not enough stock) */
  available: boolean
  /** kopecks; 0 for unavailable lines */
  lineTotal: number
}

/** GET /v1/cart and every cart mutation. */
export interface CartView {
  items: CartLine[]
  /** units across available lines */
  count: number
  /** kopecks, available lines only */
  total: number
}

/** Snapshot of a bought product: title and price frozen at checkout. */
export interface OrderItem {
  id: number
  productId: number
  title: string
  slug: string
  /** kopecks per unit */
  price: number
  quantity: number
}

/** One order per seller. Dates are ISO strings in JSON. */
export interface Order {
  id: number
  buyerId: number
  sellerId: number
  status: OrderStatus
  /** kopecks */
  total: number
  contactName: string
  phone: string
  address: string
  comment: string | null
  createdAt: string
  updatedAt: string
  items: OrderItem[]
}

/** Error body of api (Nest HttpException + our fields). */
export interface ApiErrorBody {
  statusCode?: number
  error?: string
  message?: string | string[]
  errors?: { path: string; message: string }[]
  productId?: number
  stock?: number
}
