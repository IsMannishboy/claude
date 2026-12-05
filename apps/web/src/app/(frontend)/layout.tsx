import Link from 'next/link'
import React from 'react'

import { LogoutButton } from '@/components/LogoutButton'
import { apiGet, type CartView } from '@/lib/api'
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
  const [{ user }, cart] = await Promise.all([getPayloadAndUser(), apiGet<CartView>('/v1/cart')])
  const canManage = user?.role === 'admin' || user?.role === 'seller'
  const cartCount = cart?.count ?? 0

  return (
    <html lang="ru">
      <body>
        <header className="header">
          <div className="container header__inner">
            <Link href="/" className="logo">
              Маркетплейс
            </Link>
            <nav className="header__nav">
              <Link href="/cart" className="cart-link">
                Корзина{cartCount > 0 && <span className="cart-link__count">{cartCount}</span>}
              </Link>
              {user ? (
                <>
                  <Link href="/orders">Мои заказы</Link>
                  {canManage && <Link href="/seller/orders">Заказы покупателей</Link>}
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
