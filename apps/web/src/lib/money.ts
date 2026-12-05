const whole = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
})
const withKopecks = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Prices are stored as integer kopecks: 199900 -> "1 999 ₽", 199950 -> "1 999,50 ₽". */
export const formatPrice = (kopecks: number): string =>
  (kopecks % 100 === 0 ? whole : withKopecks).format(kopecks / 100)
