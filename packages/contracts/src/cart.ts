import { z } from 'zod'

/** Max units of one product in a cart line. */
export const MAX_QUANTITY_PER_LINE = 99

/** Guest carts untouched for this long are deleted; also the cart_id cookie lifetime. */
export const GUEST_CART_TTL_DAYS = 30

/** httpOnly cookie that identifies a guest cart. */
export const CART_COOKIE = 'cart_id'

const quantity = z
  .number({ error: 'Укажите количество' })
  .int('Количество должно быть целым')
  .min(0, 'Количество не может быть отрицательным')
  .max(MAX_QUANTITY_PER_LINE, `Не больше ${MAX_QUANTITY_PER_LINE} шт. одного товара`)

/** POST /v1/cart/items */
export const addToCartSchema = z.object({
  productId: z.number({ error: 'Не указан товар' }).int().positive('Не указан товар'),
  quantity: quantity.min(1, 'Минимум 1 шт.').default(1),
})
export type AddToCartInput = z.input<typeof addToCartSchema>

/** PUT /v1/cart/items/:productId — 0 removes the line. */
export const setCartQuantitySchema = z.object({ quantity })
export type SetCartQuantityInput = z.input<typeof setCartQuantitySchema>
