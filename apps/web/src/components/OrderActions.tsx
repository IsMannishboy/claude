'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { BUYER_CANCELLABLE } from '@marketplace/contracts'

import { apiError, NEXT_STATUS, STATUS_LABEL, type OrderStatus } from '@/lib/apiShared'

/** Buyer: "cancel" while new. Seller/admin: move to any allowed next status. */
export function OrderActions({ id, status, as }: { id: number; status: OrderStatus; as: 'buyer' | 'seller' }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const next: OrderStatus[] =
    as === 'seller' ? [...NEXT_STATUS[status]] : BUYER_CANCELLABLE.includes(status) ? ['cancelled'] : []
  if (next.length === 0) return null

  async function go(to: OrderStatus) {
    if (to === 'cancelled' && !confirm('Отменить заказ?')) return
    setBusy(true)
    setError(null)
    const res =
      as === 'buyer'
        ? await fetch(`/v1/orders/${id}/cancel`, { method: 'POST', credentials: 'include' })
        : await fetch(`/v1/orders/${id}/status`, {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: to }),
          })
    if (!res.ok) setError(await apiError(res))
    setBusy(false)
    router.refresh()
  }

  return (
    <div className="order-actions">
      {next.map((to) => (
        <button
          key={to}
          className={to === 'cancelled' ? 'button button--small button--ghost' : 'button button--small'}
          disabled={busy}
          onClick={() => go(to)}
        >
          {to === 'cancelled' ? 'Отменить' : `→ ${STATUS_LABEL[to]}`}
        </button>
      ))}
      {error && <span className="form-error">{error}</span>}
    </div>
  )
}
