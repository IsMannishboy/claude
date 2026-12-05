import Link from 'next/link'
import { redirect } from 'next/navigation'

import { OrderCard } from '@/components/OrderCard'
import { apiGet, type Order } from '@/lib/api'
import { getPayloadAndUser } from '@/lib/currentUser'

export const metadata = { title: 'Мои заказы' }

type SearchParams = Promise<{ placed?: string }>

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const { user } = await getPayloadAndUser()
  if (!user) redirect('/login?next=/orders')
  const [{ placed }, orders] = await Promise.all([searchParams, apiGet<Order[]>('/v1/orders')])

  return (
    <>
      <h1>Мои заказы</h1>
      {placed && <p className="notice">Спасибо! Заказ оформлен, продавец скоро его подтвердит.</p>}
      {!orders ? (
        <p className="form-error">Не удалось загрузить заказы.</p>
      ) : orders.length === 0 ? (
        <p className="empty">
          Заказов пока нет. <Link href="/">В каталог</Link>
        </p>
      ) : (
        <div className="orders">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} as="buyer" />
          ))}
        </div>
      )}
    </>
  )
}
