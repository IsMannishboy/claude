import Link from 'next/link'
import { redirect } from 'next/navigation'

import { CheckoutForm } from '@/components/CheckoutForm'
import { apiGet, type CartView } from '@/lib/api'
import { getPayloadAndUser } from '@/lib/currentUser'
import { formatPrice } from '@/lib/money'

export const metadata = { title: 'Оформление заказа' }

export default async function CheckoutPage() {
  const { user } = await getPayloadAndUser()
  if (!user) redirect('/login?next=/checkout')

  const cart = await apiGet<CartView>('/v1/cart')
  if (!cart || cart.items.length === 0) redirect('/cart')
  if (cart.items.some((i) => !i.available)) redirect('/cart')

  const sellers = new Set(cart.items.map((i) => i.product?.sellerId)).size

  return (
    <div className="checkout">
      <section>
        <h1>Оформление заказа</h1>
        <CheckoutForm defaultName={user.name ?? ''} />
      </section>
      <aside className="checkout__summary">
        <h2>Ваш заказ</h2>
        <ul className="order__items">
          {cart.items.map((i) => (
            <li key={i.productId}>
              <span>{i.product?.title}</span>
              <span className="muted">
                {i.quantity} × {formatPrice(i.product?.price ?? 0)}
              </span>
            </li>
          ))}
        </ul>
        <p>
          Итого: <span className="price">{formatPrice(cart.total)}</span>
        </p>
        {sellers > 1 && (
          <p className="muted">Товары от {sellers} продавцов — будет создано {sellers} заказа.</p>
        )}
        <Link href="/cart">← Изменить корзину</Link>
      </aside>
    </div>
  )
}
