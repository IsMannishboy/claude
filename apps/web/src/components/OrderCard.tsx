import Link from 'next/link'

import { STATUS_LABEL, type Order } from '@/lib/api'
import { formatPrice } from '@/lib/money'
import { OrderActions } from './OrderActions'

const dateFmt = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })

export function OrderCard({ order, as }: { order: Order; as: 'buyer' | 'seller' }) {
  return (
    <article className="order">
      <header className="order__head">
        <strong>Заказ №{order.id}</strong>
        <span className="muted">{dateFmt.format(new Date(order.createdAt))}</span>
        <span className={`status status--${order.status}`}>{STATUS_LABEL[order.status]}</span>
      </header>
      <ul className="order__items">
        {order.items.map((i) => (
          <li key={i.id}>
            <Link href={`/products/${i.slug}`}>{i.title}</Link>
            <span className="muted">
              {i.quantity} × {formatPrice(i.price)}
            </span>
          </li>
        ))}
      </ul>
      {as === 'seller' && (
        <p className="order__contact">
          {order.contactName}, {order.phone}
          <br />
          {order.address}
          {order.comment && (
            <>
              <br />
              <span className="muted">«{order.comment}»</span>
            </>
          )}
        </p>
      )}
      <footer className="order__foot">
        <span className="price">{formatPrice(order.total)}</span>
        <OrderActions id={order.id} status={order.status} as={as} />
      </footer>
    </article>
  )
}
