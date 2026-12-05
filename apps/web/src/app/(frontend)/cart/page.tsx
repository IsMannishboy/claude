import { CartEditor } from '@/components/CartEditor'
import { apiGet, type CartView } from '@/lib/api'
import { getPayloadAndUser } from '@/lib/currentUser'

export const metadata = { title: 'Корзина' }

export default async function CartPage() {
  const [{ user }, cart] = await Promise.all([getPayloadAndUser(), apiGet<CartView>('/v1/cart')])
  return (
    <>
      <h1>Корзина</h1>
      {cart ? (
        <CartEditor initial={cart} loggedIn={!!user} />
      ) : (
        <p className="form-error">Корзина временно недоступна. Попробуйте обновить страницу.</p>
      )}
    </>
  )
}
