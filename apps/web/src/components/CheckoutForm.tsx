'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'

import { apiError } from '@/lib/apiShared'

export function CheckoutForm({ defaultName }: { defaultName: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError(null)
    const res = await fetch('/v1/orders', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contactName: form.get('contactName'),
        phone: form.get('phone'),
        address: form.get('address'),
        comment: form.get('comment') || null,
      }),
    })
    if (res.ok) {
      router.push('/orders?placed=1')
      router.refresh()
      return
    }
    setError(await apiError(res, 'Не удалось оформить заказ'))
    setBusy(false)
  }

  return (
    <form className="auth-form checkout-form" onSubmit={onSubmit}>
      <label>
        Имя получателя
        <input name="contactName" required maxLength={100} defaultValue={defaultName} autoComplete="name" />
      </label>
      <label>
        Телефон
        <input name="phone" type="tel" required placeholder="+7 900 123-45-67" autoComplete="tel" />
      </label>
      <label>
        Адрес доставки
        <input name="address" required minLength={5} maxLength={500} autoComplete="street-address" />
      </label>
      <label>
        Комментарий
        <input name="comment" maxLength={1000} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button" disabled={busy}>
        Подтвердить заказ
      </button>
      <p className="muted">Оплата при получении.</p>
    </form>
  )
}
