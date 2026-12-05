import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { asDoc, getProductBySlug, productImages, sellerName } from '@/lib/catalog'
import { getPayloadAndUser } from '@/lib/currentUser'
import { formatPrice } from '@/lib/money'
import type { Category } from '@/payload-types'

type Params = Promise<{ slug: string }>

async function load(slug: string) {
  const { payload, user } = await getPayloadAndUser()
  return getProductBySlug(payload, user, slug)
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const product = await load((await params).slug)
  return { title: product?.title ?? 'Товар не найден' }
}

export default async function ProductPage({ params }: { params: Params }) {
  const product = await load((await params).slug)
  if (!product) notFound()

  const images = productImages(product)
  const category = asDoc<Category>(product.category)
  const seller = sellerName(product)
  const inStock = product.stock > 0

  return (
    <article className="product">
      <nav className="breadcrumbs">
        <Link href="/">Каталог</Link>
        {category && (
          <>
            {' / '}
            <Link href={`/?category=${category.slug}`}>{category.name}</Link>
          </>
        )}
      </nav>

      <div className="product__layout">
        <div className="product__gallery">
          {images.length === 0 ? (
            <div className="product__noimage">Нет фото</div>
          ) : (
            images.map((img, i) => (
              <div className="product__image" key={img.id}>
                <Image
                  src={img.sizes?.large?.url || img.url || ''}
                  alt={img.alt}
                  fill
                  priority={i === 0}
                  sizes="(max-width: 800px) 100vw, 600px"
                />
              </div>
            ))
          )}
        </div>

        <div className="product__info">
          <h1>{product.title}</h1>
          <p className="product__price price">{formatPrice(product.price)}</p>
          <p className={inStock ? 'stock' : 'stock stock--out'}>
            {inStock ? `В наличии: ${product.stock} шт.` : 'Нет в наличии'}
          </p>
          {seller && <p className="muted">Продавец: {seller}</p>}
          {/* Cart arrives in the next task. */}
          <button className="button" disabled title="Корзина появится в следующей версии">
            В корзину
          </button>
          {product.description && (
            <div className="product__description">
              <RichText data={product.description} />
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
