'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { MAX_QUANTITY_PER_LINE } from '@marketplace/contracts'

import { apiError, type CartView } from '@/lib/apiShared'
import { formatPrice } from '@/lib/money'

export function CartEditor({ initial, loggedIn }: { initial: CartView; loggedIn: boolean }) {
  const router = useRouter()
  const [cart, setCart] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function mutate(url: string, init: RequestInit) {
    setBusy(true)
    setError(null)
    const res = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...init,
    })
    if (res.ok) setCart((await res.json()) as CartView)
    else setError(await apiError(res))
    setBusy(false)
    router.refresh()
  }

  const setQty = (productId: number, quantity: number) =>
    mutate(`/v1/cart/items/${productId}`, { method: 'PUT', body: JSON.stringify({ quantity }) })
  const remove = (productId: number) => mutate(`/v1/cart/items/${productId}`, { method: 'DELETE' })

  if (cart.items.length === 0) {
    return (
      <div className="empty">
        <p>Корзина пуста.</p>
        <Link href="/" className="button">
          В каталог
        </Link>
      </div>
    )
  }

  const hasUnavailable = cart.items.some((i) => !i.available)

  return (
    <div className="cart">
      <ul className="cart__lines">
        {cart.items.map((line) => {
          const p = line.product
          return (
            <li key={line.productId} className={line.available ? 'cart-line' : 'cart-line cart-line--off'}>
              <div className="cart-line__image">
                {p?.imageUrl ? <Image src={p.imageUrl} alt={p.title} fill sizes="80px" /> : null}
              </div>
              <div className="cart-line__info">
                {p ? <Link href={`/products/${p.slug}`}>{p.title}</Link> : <span>Товар снят с продажи</span>}
                {p && <span className="muted">{formatPrice(p.price)} / шт.</span>}
                {p && !line.available && <span className="form-error">В наличии только {p.stock} шт.</span>}
              </div>
              <div className="cart-line__qty">
                {p && (
                  <>
                    <button
                      className="qty-btn"
                      disabled={busy || line.quantity <= 1}
                      onClick={() => setQty(line.productId, line.quantity - 1)}
                      aria-label="Меньше"
                    >
                      −
                    </button>
                    <span>{line.quantity}</span>
                    <button
                      className="qty-btn"
                      disabled={busy || line.quantity >= Math.min(p.stock, MAX_QUANTITY_PER_LINE)}
                      onClick={() => setQty(line.productId, line.quantity + 1)}
                      aria-label="Больше"
                    >
                      +
                    </button>
                  </>
                )}
              </div>
              <div className="cart-line__total price">{line.available ? formatPrice(line.lineTotal) : '—'}</div>
              <button className="link-button" disabled={busy} onClick={() => remove(line.productId)}>
                Удалить
              </button>
            </li>
          )
        })}
      </ul>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="cart__summary">
        <div>
          Итого ({cart.count} шт.): <span className="price">{formatPrice(cart.total)}</span>
        </div>
        {hasUnavailable && <p className="form-error">Уберите недоступные товары, чтобы оформить заказ.</p>}
        <Link
          href={loggedIn ? '/checkout' : '/login?next=/checkout'}
          className="button"
          aria-disabled={hasUnavailable}
          onClick={(e) => hasUnavailable && e.preventDefault()}
        >
          {loggedIn ? 'Оформить заказ' : 'Войти и оформить'}
        </Link>
      </div>
    </div>
  )
}
