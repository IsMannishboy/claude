import Link from 'next/link'
import React from 'react'

import { LogoutButton } from '@/components/LogoutButton'
import { getPayloadAndUser } from '@/lib/currentUser'
import './styles.css'

// The storefront is per-request: the header depends on the logged-in user and
// products change at any time. Also keeps `next build` from touching the database.
export const dynamic = 'force-dynamic'

export const metadata = {
  description: 'Простой маркетплейс',
  title: { default: 'Маркетплейс', template: '%s — Маркетплейс' },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user } = await getPayloadAndUser()
  const canManage = user?.role === 'admin' || user?.role === 'seller'

  return (
    <html lang="ru">
      <body>
        <header className="header">
          <div className="container header__inner">
            <Link href="/" className="logo">
              Маркетплейс
            </Link>
            <nav className="header__nav">
              {user ? (
                <>
                  {canManage && <Link href="/admin">Кабинет продавца</Link>}
                  <span className="muted">{user.name || user.email}</span>
                  <LogoutButton />
                </>
              ) : (
                <>
                  <Link href="/login">Войти</Link>
                  <Link href="/register" className="button button--small">
                    Регистрация
                  </Link>
                </>
              )}
            </nav>
          </div>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  )
}
