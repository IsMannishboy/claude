'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { MAX_QUANTITY_PER_LINE } from '@marketplace/contracts'

import { apiError } from '@/lib/apiShared'

export function AddToCart({ productId, stock }: { productId: number; stock: number }) {
  const router = useRouter()
  const [qty, setQty] = useState(1)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  if (stock <= 0) {
    return (
      <button className="button" disabled>
        Нет в наличии
      </button>
    )
  }

  async function add() {
    setBusy(true)
    setMessage(null)
    const res = await fetch('/v1/cart/items', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, quantity: qty }),
    })
    setMessage(res.ok ? { ok: true, text: 'Добавлено в корзину' } : { ok: false, text: await apiError(res) })
    setBusy(false)
    if (res.ok) router.refresh() // header cart counter
  }

  return (
    <div className="add-to-cart">
      <div className="add-to-cart__row">
        <input
          type="number"
          min={1}
          max={Math.min(stock, MAX_QUANTITY_PER_LINE)}
          value={qty}
          onChange={(e) => setQty(Math.max(1, Math.min(Number(e.target.value) || 1, stock, MAX_QUANTITY_PER_LINE)))}
          aria-label="Количество"
          className="qty-input"
        />
        <button className="button" onClick={add} disabled={busy}>
          В корзину
        </button>
      </div>
      {message && (
        <p className={message.ok ? 'form-ok' : 'form-error'} role="status">
          {message.text} {message.ok && <Link href="/cart">Перейти в корзину →</Link>}
        </p>
      )}
    </div>
  )
}
