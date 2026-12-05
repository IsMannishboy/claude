/**
 * Shared by server and client code in web.
 * Response shapes, statuses and validation are the api contract: @marketplace/contracts.
 */
import type { ApiErrorBody } from '@marketplace/contracts'

export type {
  CartLine,
  CartView,
  Order,
  OrderItem,
  OrderStatus,
  ProductInfo,
} from '@marketplace/contracts'
export { NEXT_STATUS, STATUS_LABEL } from '@marketplace/contracts'

/** Human-readable error text from an api error response. */
export async function apiError(res: Response, fallback = 'Что-то пошло не так'): Promise<string> {
  try {
    const body = (await res.json()) as ApiErrorBody
    if (body.errors?.length) return body.errors.map((e) => e.message).join('; ')
    if (typeof body.message === 'string') return body.message
  } catch {}
  return fallback
}
