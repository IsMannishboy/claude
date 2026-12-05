import Link from 'next/link'

import { Pagination } from '@/components/Pagination'
import { ProductCard } from '@/components/ProductCard'
import { getCatalog, getCategories } from '@/lib/catalog'
import { getPayloadAndUser } from '@/lib/currentUser'

type SearchParams = Promise<{ q?: string; category?: string; page?: string }>

export default async function CatalogPage({ searchParams }: { searchParams: SearchParams }) {
  const { q, category: categorySlug, page } = await searchParams
  const { payload, user } = await getPayloadAndUser()

  const [{ products, category }, categories] = await Promise.all([
    getCatalog(payload, user, { q, category: categorySlug, page: Number(page) || 1 }),
    getCategories(payload),
  ])

  const filterHref = (slug?: string) => {
    const sp = new URLSearchParams()
    if (q) sp.set('q', q)
    if (slug) sp.set('category', slug)
    const qs = sp.toString()
    return qs ? `/?${qs}` : '/'
  }

  return (
    <div className="catalog">
      <aside className="catalog__sidebar">
        <h2 className="sidebar-title">Категории</h2>
        <ul className="category-list">
          <li>
            <Link href={filterHref()} className={!categorySlug ? 'active' : undefined}>
              Все товары
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={filterHref(c.slug)} className={c.slug === categorySlug ? 'active' : undefined}>
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </aside>

      <section className="catalog__main">
        <form className="search" action="/" method="get" role="search">
          {categorySlug && <input type="hidden" name="category" value={categorySlug} />}
          <input name="q" type="search" placeholder="Поиск товаров" defaultValue={q} aria-label="Поиск" />
          <button className="button">Найти</button>
        </form>

        <h1 className="catalog__title">
          {category ? category.name : categorySlug ? 'Категория не найдена' : 'Все товары'}
          {q && <span className="muted"> · «{q}»</span>}
        </h1>

        {products.docs.length === 0 ? (
          <p className="empty">Ничего не найдено.</p>
        ) : (
          <div className="grid">
            {products.docs.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}

        <Pagination
          page={products.page ?? 1}
          totalPages={products.totalPages}
          params={{ q, category: categorySlug }}
        />
      </section>
    </div>
  )
}
