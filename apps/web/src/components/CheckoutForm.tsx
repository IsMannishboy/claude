'use client'

import { checkoutSchema, type CheckoutInput } from '@marketplace/contracts'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'

import { apiError } from '@/lib/apiShared'

type Field = keyof CheckoutInput
type FieldErrors = Partial<Record<Field, string>>

export function CheckoutForm({ defaultName }: { defaultName: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const input: CheckoutInput = {
      contactName: String(form.get('contactName') ?? ''),
      phone: String(form.get('phone') ?? ''),
      address: String(form.get('address') ?? ''),
      comment: String(form.get('comment') ?? '') || null,
    }

    // Same schema api validates with: errors show up instantly, next to the field.
    const parsed = checkoutSchema.safeParse(input)
    if (!parsed.success) {
      const errs: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as Field
        errs[field] ??= issue.message
      }
      setFieldErrors(errs)
      return
    }

    setFieldErrors({})
    setBusy(true)
    setError(null)
    const res = await fetch('/v1/orders', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed.data),
    })
    if (res.ok) {
      router.push('/orders?placed=1')
      router.refresh()
      return
    }
    setError(await apiError(res, 'Не удалось оформить заказ'))
    setBusy(false)
  }

  const fieldError = (f: Field) =>
    fieldErrors[f] ? (
      <span className="field-error" id={`${f}-error`}>
        {fieldErrors[f]}
      </span>
    ) : null
  const aria = (f: Field) => ({
    'aria-invalid': fieldErrors[f] ? true : undefined,
    'aria-describedby': fieldErrors[f] ? `${f}-error` : undefined,
  })

  return (
    <form className="auth-form checkout-form" onSubmit={onSubmit} noValidate>
      <label>
        Имя получателя
        <input name="contactName" defaultValue={defaultName} autoComplete="name" {...aria('contactName')} />
        {fieldError('contactName')}
      </label>
      <label>
        Телефон
        <input name="phone" type="tel" placeholder="+7 900 123-45-67" autoComplete="tel" {...aria('phone')} />
        {fieldError('phone')}
      </label>
      <label>
        Адрес доставки
        <input name="address" autoComplete="street-address" {...aria('address')} />
        {fieldError('address')}
      </label>
      <label>
        Комментарий
        <input name="comment" {...aria('comment')} />
        {fieldError('comment')}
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
