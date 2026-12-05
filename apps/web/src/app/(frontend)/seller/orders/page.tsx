import Link from 'next/link'
import { redirect } from 'next/navigation'

import { OrderCard } from '@/components/OrderCard'
import { apiGet, STATUS_LABEL, type Order, type OrderStatus } from '@/lib/api'
import { getPayloadAndUser } from '@/lib/currentUser'

export const metadata = { title: 'Заказы покупателей' }

type SearchParams = Promise<{ status?: string }>

export default async function SellerOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const { user } = await getPayloadAndUser()
  if (!user) redirect('/login?next=/seller/orders')
  if (user.role !== 'seller' && user.role !== 'admin') redirect('/')

  const { status } = await searchParams
  const filter = status && status in STATUS_LABEL ? (status as OrderStatus) : undefined
  const orders = await apiGet<Order[]>(`/v1/seller/orders${filter ? `?status=${filter}` : ''}`)

  return (
    <>
      <h1>{user.role === 'admin' ? 'Все заказы' : 'Заказы покупателей'}</h1>
      <nav className="status-filter">
        <Link href="/seller/orders" className={!filter ? 'active' : undefined}>
          Все
        </Link>
        {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => (
          <Link key={s} href={`/seller/orders?status=${s}`} className={filter === s ? 'active' : undefined}>
            {STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      {!orders ? (
        <p className="form-error">Не удалось загрузить заказы.</p>
      ) : orders.length === 0 ? (
        <p className="empty">Заказов нет.</p>
      ) : (
        <div className="orders">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} as="seller" />
          ))}
        </div>
      )}
    </>
  )
}
