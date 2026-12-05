import Image from 'next/image'
import Link from 'next/link'

import { formatPrice } from '@/lib/money'
import { productImages } from '@/lib/catalog'
import type { Product } from '@/payload-types'

export function ProductCard({ product }: { product: Product }) {
  const image = productImages(product)[0]
  const src = image?.sizes?.card?.url || image?.url
  const soldOut = product.stock <= 0

  return (
    <Link href={`/products/${product.slug}`} className="card">
      <div className="card__image">
        {src ? (
          <Image src={src} alt={image?.alt ?? product.title} fill sizes="(max-width: 600px) 50vw, 300px" />
        ) : (
          <span className="card__noimage">Нет фото</span>
        )}
      </div>
      <div className="card__body">
        <h3 className="card__title">{product.title}</h3>
        <div className="card__meta">
          <span className="price">{formatPrice(product.price)}</span>
          {soldOut && <span className="badge badge--muted">Нет в наличии</span>}
        </div>
      </div>
    </Link>
  )
}
