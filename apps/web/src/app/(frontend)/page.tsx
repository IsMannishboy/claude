import Link from 'next/link'
import React from 'react'

// Placeholder: the storefront (catalog, product page, cart) comes in a later task.
export default function HomePage() {
  return (
    <div className="home">
      <div className="content">
        <h1>Marketplace</h1>
        <p>Storefront coming soon.</p>
      </div>
      <div className="links">
        <Link className="admin" href="/admin">
          Admin panel
        </Link>
      </div>
    </div>
  )
}
