/**
 * Order lifecycle shared by api (enforces it) and web (shows labels and buttons).
 *
 *   new ─► confirmed ─► shipped ─► delivered
 *    └──────┴─► cancelled
 */
export const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** Allowed moves for the seller side (seller of the order, or admin). */
export const NEXT_STATUS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

/** A buyer may only cancel their own order, and only before the seller confirms it. */
export const BUYER_CANCELLABLE: readonly OrderStatus[] = ['new']

export const canTransition = (from: OrderStatus, to: OrderStatus): boolean =>
  NEXT_STATUS[from].includes(to)

export const isOrderStatus = (v: unknown): v is OrderStatus =>
  typeof v === 'string' && (ORDER_STATUSES as readonly string[]).includes(v)

export const STATUS_LABEL: Readonly<Record<OrderStatus, string>> = {
  new: 'Новый',
  confirmed: 'Подтверждён',
  shipped: 'Отправлен',
  delivered: 'Доставлен',
  cancelled: 'Отменён',
}
