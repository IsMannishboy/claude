'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'

type Mode = 'login' | 'register'

/** Payload REST errors: { errors: [{ message, data?: { errors: [{ message }] } }] } */
function errorMessage(body: unknown, fallback: string): string {
  const err = (body as { errors?: { message?: string; data?: { errors?: { message?: string }[] } }[] })
    ?.errors?.[0]
  return err?.data?.errors?.[0]?.message || err?.message || fallback
}

const login = (email: string, password: string) =>
  fetch('/api/users/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter()
  const next = useSearchParams().get('next')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email') ?? '')
    const password = String(form.get('password') ?? '')
    const name = String(form.get('name') ?? '')
    setBusy(true)
    setError(null)
    try {
      if (mode === 'register') {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, name: name || undefined }),
        })
        if (!res.ok) throw new Error(errorMessage(await res.json(), 'Не удалось зарегистрироваться'))
      }
      const res = await login(email, password)
      if (!res.ok) throw new Error(errorMessage(await res.json(), 'Неверный email или пароль'))
      // Only same-site relative paths, to avoid open redirects.
      router.push(next && next.startsWith('/') && !next.startsWith('//') ? next : '/')
      router.refresh()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit}>
      <h1>{mode === 'login' ? 'Вход' : 'Регистрация'}</h1>
      {mode === 'register' && (
        <label>
          Имя
          <input name="name" autoComplete="name" />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Пароль
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button" disabled={busy}>
        {mode === 'login' ? 'Войти' : 'Зарегистрироваться'}
      </button>
      <p className="muted">
        {mode === 'login' ? (
          <>
            Нет аккаунта? <Link href="/register">Регистрация</Link>
          </>
        ) : (
          <>
            Уже есть аккаунт? <Link href="/login">Войти</Link>
          </>
        )}
      </p>
    </form>
  )
}
