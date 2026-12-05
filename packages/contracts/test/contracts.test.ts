import { describe, expect, it } from 'vitest'

import {
  BUYER_CANCELLABLE,
  canTransition,
  checkoutSchema,
  isOrderStatus,
  MAX_QUANTITY_PER_LINE,
  NEXT_STATUS,
  ORDER_STATUSES,
  addToCartSchema,
  sessionKey,
  STATUS_LABEL,
  userSessionsKey,
} from '../src/index.js'
import { internalToken, verifyInternalToken } from '../src/server.js'

describe('order statuses', () => {
  it('every status has a label and a transition entry', () => {
    for (const s of ORDER_STATUSES) {
      expect(STATUS_LABEL[s]).toBeTruthy()
      expect(NEXT_STATUS[s]).toBeDefined()
    }
  })

  it('follows new -> confirmed -> shipped -> delivered, cancel before shipping', () => {
    expect(canTransition('new', 'confirmed')).toBe(true)
    expect(canTransition('new', 'shipped')).toBe(false)
    expect(canTransition('confirmed', 'cancelled')).toBe(true)
    expect(canTransition('shipped', 'cancelled')).toBe(false)
    expect(canTransition('delivered', 'new')).toBe(false)
    expect(NEXT_STATUS.cancelled).toEqual([])
    expect(BUYER_CANCELLABLE).toEqual(['new'])
  })

  it('recognises statuses', () => {
    expect(isOrderStatus('shipped')).toBe(true)
    expect(isOrderStatus('lost')).toBe(false)
    expect(isOrderStatus(undefined)).toBe(false)
  })
})

describe('validation', () => {
  it('checkout: trims, accepts real phones, explains errors in Russian', () => {
    const ok = checkoutSchema.safeParse({
      contactName: '  Иван ',
      phone: '+7 (900) 123-45-67',
      address: 'Москва, ул. Тестовая, 1',
    })
    expect(ok.success && ok.data.contactName).toBe('Иван')

    const bad = checkoutSchema.safeParse({ contactName: '', phone: 'abc', address: '1' })
    expect(bad.success).toBe(false)
    const messages = bad.error!.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
    expect(messages).toEqual([
      'contactName: Укажите имя',
      'phone: Неверный формат телефона',
      'address: Укажите адрес доставки',
    ])
  })

  it('cart: quantity defaults to 1 and is capped', () => {
    expect(addToCartSchema.parse({ productId: 5 })).toEqual({ productId: 5, quantity: 1 })
    const tooMany = addToCartSchema.safeParse({ productId: 5, quantity: MAX_QUANTITY_PER_LINE + 1 })
    expect(tooMany.error?.issues[0].message).toBe('Не больше 99 шт. одного товара')
    expect(addToCartSchema.safeParse({ productId: 0 }).success).toBe(false)
  })
})

describe('keys and tokens', () => {
  it('session cache keys are stable (shared by api and web)', () => {
    expect(sessionKey('abc')).toBe('session:abc')
    expect(userSessionsKey(42)).toBe('user-sessions:42')
  })

  it('internal token is deterministic, secret-bound and verified in constant time', () => {
    const t = internalToken('s3cret')
    expect(t).toMatch(/^[0-9a-f]{64}$/)
    expect(internalToken('s3cret')).toBe(t)
    expect(internalToken('other')).not.toBe(t)
    expect(verifyInternalToken('s3cret', t)).toBe(true)
    expect(verifyInternalToken('s3cret', t.slice(1))).toBe(false)
    expect(verifyInternalToken('s3cret', null)).toBe(false)
    expect(verifyInternalToken(undefined, t)).toBe(false)
  })
})
