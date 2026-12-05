import { z } from 'zod'

import { ORDER_STATUSES } from './orders.js'

/** POST /v1/orders — validated in the browser form and again in api. */
export const checkoutSchema = z.object({
  contactName: z.string().trim().min(1, 'Укажите имя').max(100, 'Слишком длинное имя'),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{5,25}$/, 'Неверный формат телефона'),
  address: z.string().trim().min(5, 'Укажите адрес доставки').max(500, 'Слишком длинный адрес'),
  comment: z.string().trim().max(1000, 'Слишком длинный комментарий').optional().nullable(),
})
export type CheckoutInput = z.input<typeof checkoutSchema>
export type Contact = z.output<typeof checkoutSchema>

/** PATCH /v1/orders/:id/status */
export const orderStatusChangeSchema = z.object({ status: z.enum(ORDER_STATUSES) })
export type OrderStatusChangeInput = z.input<typeof orderStatusChangeSchema>
