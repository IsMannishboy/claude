import Link from 'next/link'

export default function ProductNotFound() {
  return (
    <div className="empty">
      <h1>Товар не найден</h1>
      <p>
        Возможно, он снят с продажи. <Link href="/">Вернуться в каталог</Link>
      </p>
    </div>
  )
}
