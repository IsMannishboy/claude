import Link from 'next/link'

type Props = {
  page: number
  totalPages: number
  /** Current query params, kept on every page link. */
  params: Record<string, string | undefined>
}

export function Pagination({ page, totalPages, params }: Props) {
  if (totalPages <= 1) return null
  const href = (p: number) => {
    const sp = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v)
    if (p > 1) sp.set('page', String(p))
    else sp.delete('page')
    const qs = sp.toString()
    return qs ? `/?${qs}` : '/'
  }
  return (
    <nav className="pagination" aria-label="Страницы">
      {page > 1 ? <Link href={href(page - 1)}>← Назад</Link> : <span />}
      <span>
        Страница {page} из {totalPages}
      </span>
      {page < totalPages ? <Link href={href(page + 1)}>Вперёд →</Link> : <span />}
    </nav>
  )
}
