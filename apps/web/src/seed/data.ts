/**
 * Seed data definitions. All seed accounts use the @seed.local domain and the
 * password below; everything created by the seed is owned by these accounts,
 * which is how `seed reset` finds (only) seed data.
 */

export const SEED_DOMAIN = 'seed.local'
export const SEED_PASSWORD = 'seed12345'

export type SeedUser = { email: string; name: string; role: 'admin' | 'seller' | 'buyer' }

export const SEED_ADMIN: SeedUser = {
  email: `admin@${SEED_DOMAIN}`,
  name: 'Админ (сид)',
  role: 'admin',
}

export const SEED_SELLERS: SeedUser[] = [
  { email: `seller1@${SEED_DOMAIN}`, name: 'Магазин «Техно»', role: 'seller' },
  { email: `seller2@${SEED_DOMAIN}`, name: 'Лавка у дома', role: 'seller' },
  { email: `seller3@${SEED_DOMAIN}`, name: 'Книжный уголок', role: 'seller' },
  { email: `seller4@${SEED_DOMAIN}`, name: 'Спорт и отдых', role: 'seller' },
  // Edge case: a seller without any products.
  { email: `seller5@${SEED_DOMAIN}`, name: 'Новый продавец без товаров', role: 'seller' },
]

const FIRST = [
  'Анна',
  'Иван',
  'Мария',
  'Пётр',
  'Ольга',
  'Дмитрий',
  'Елена',
  'Сергей',
  'Наталья',
  'Алексей',
  'Юлия',
  'Максим',
]
const LAST = [
  'Иванова',
  'Смирнов',
  'Кузнецова',
  'Попов',
  'Соколова',
  'Лебедев',
  'Козлова',
  'Новиков',
  'Морозова',
  'Волков',
  'Павлова',
  'Фёдоров',
]

export const SEED_BUYERS: SeedUser[] = FIRST.map((first, i) => ({
  email: `buyer${i + 1}@${SEED_DOMAIN}`,
  name: `${first} ${LAST[i]}`,
  role: 'buyer' as const,
}))

export type CategoryDef = {
  name: string
  slug: string
  hue: number
  /** index into SEED_SELLERS (main seller of the category) */
  sellers: number[]
  /** price range in roubles */
  price: [number, number]
  stock: [number, number]
  /** title = `${pick(kinds)} ${pick(names)} ${pick(suffixes)}` */
  kinds: string[]
  names: string[]
  suffixes: string[]
  facts: string[]
}

export const CATEGORIES: CategoryDef[] = [
  {
    name: 'Смартфоны',
    slug: 'smartphones',
    hue: 210,
    sellers: [0],
    price: [8_990, 129_990],
    stock: [0, 40],
    kinds: ['Смартфон'],
    names: ['Аврора', 'Вега', 'Орион', 'Сириус', 'Полярис', 'Альтаир'],
    suffixes: ['12', '13 Pro', 'Lite', 'Max', 'Mini', 'S', 'Ultra'],
    facts: [
      'Экран 6,5" OLED.',
      'Аккумулятор 5000 мА·ч.',
      'Тройная камера 50 Мп.',
      'Поддержка 5G и NFC.',
      'Быстрая зарядка 65 Вт.',
    ],
  },
  {
    name: 'Ноутбуки',
    slug: 'laptops',
    hue: 250,
    sellers: [0],
    price: [34_990, 249_990],
    stock: [0, 15],
    kinds: ['Ноутбук'],
    names: ['Вега Бук', 'Орион Про', 'Сириус Эйр', 'Полярис Студио'],
    suffixes: ['14"', '15,6"', '16" OLED', '13" Lite'],
    facts: [
      '16 ГБ оперативной памяти.',
      'SSD 512 ГБ.',
      'Весит 1,3 кг.',
      'До 12 часов автономной работы.',
      'Подсветка клавиатуры.',
    ],
  },
  {
    name: 'Наушники',
    slug: 'headphones',
    hue: 280,
    sellers: [0, 1],
    price: [990, 34_990],
    stock: [0, 80],
    kinds: ['Наушники', 'Беспроводные наушники', 'Гарнитура'],
    names: ['Тишина', 'Бас', 'Эхо', 'Ритм', 'Волна'],
    suffixes: ['Pro', 'Sport', 'Air', 'ANC', '2'],
    facts: [
      'Активное шумоподавление.',
      'До 30 часов работы.',
      'Защита IPX5.',
      'Bluetooth 5.3.',
      'Микрофон для звонков.',
    ],
  },
  {
    name: 'Бытовая техника',
    slug: 'appliances',
    hue: 15,
    sellers: [1],
    price: [1_490, 89_990],
    stock: [0, 25],
    kinds: ['Чайник', 'Пылесос', 'Блендер', 'Микроволновка', 'Кофеварка', 'Утюг'],
    names: ['Домовёнок', 'Уют', 'Хозяйка', 'Чистюля'],
    suffixes: ['1000', '2000', 'Плюс', 'Компакт'],
    facts: [
      'Гарантия 2 года.',
      'Мощность 2000 Вт.',
      'Автоотключение.',
      'Лёгкая чистка.',
      'Тихая работа.',
    ],
  },
  {
    name: 'Книги',
    slug: 'books',
    hue: 40,
    sellers: [2],
    price: [290, 2_490],
    stock: [0, 60],
    kinds: ['Книга'],
    names: [
      '«Тихий берег»',
      '«Сто дорог»',
      '«Программирование на TypeScript»',
      '«Сказки на ночь»',
      '«Основы кулинарии»',
      '«История одного города»',
    ],
    suffixes: ['', '(твёрдая обложка)', '(подарочное издание)', '(мягкая обложка)'],
    facts: [
      '352 страницы.',
      'Издание 2025 года.',
      'С иллюстрациями.',
      'Бестселлер месяца.',
      'Возрастная маркировка 12+.',
    ],
  },
  {
    name: 'Одежда',
    slug: 'clothes',
    hue: 330,
    sellers: [1, 3],
    price: [690, 14_990],
    stock: [0, 50],
    kinds: ['Футболка', 'Худи', 'Куртка', 'Джинсы', 'Шапка'],
    names: ['чёрная', 'белая', 'синяя', 'зелёная', 'серая'],
    suffixes: ['S', 'M', 'L', 'XL', 'oversize'],
    facts: [
      '100% хлопок.',
      'Машинная стирка при 30°.',
      'Свободный крой.',
      'Не садится после стирки.',
    ],
  },
  {
    name: 'Спорт',
    slug: 'sport',
    hue: 130,
    sellers: [3],
    price: [490, 59_990],
    stock: [0, 30],
    kinds: [
      'Гантели',
      'Коврик для йоги',
      'Велосипед',
      'Скакалка',
      'Мяч футбольный',
      'Рюкзак туристический',
    ],
    names: ['Атлет', 'Марафон', 'Вершина', 'Старт'],
    suffixes: ['', 'Pro', '2 кг', '10 кг', '40 л'],
    facts: [
      'Для дома и зала.',
      'Нескользящее покрытие.',
      'Выдерживает до 120 кг.',
      'Лёгкий и прочный.',
    ],
  },
  {
    name: 'Дом и сад',
    slug: 'home',
    hue: 95,
    sellers: [1],
    price: [190, 24_990],
    stock: [0, 45],
    kinds: ['Лампа', 'Плед', 'Кашпо', 'Набор посуды', 'Подушка', 'Садовые ножницы'],
    names: ['Уют', 'Север', 'Лето', 'Сканди'],
    suffixes: ['', 'большой', 'набор из 3', 'мини'],
    facts: [
      'Экологичные материалы.',
      'Подходит для подарка.',
      'Можно мыть в посудомойке.',
      'Сделано в России.',
    ],
  },
]

/** Deliberate edge cases for the storefront, cart and checkout. */
export type EdgeProduct = {
  key: string
  title: string
  category: string
  seller: number
  /** kopecks */
  price: number
  stock: number
  active?: boolean
  images: number
  note: string
}

export const EDGE_PRODUCTS: EdgeProduct[] = [
  {
    key: 'out-of-stock',
    title: 'Распроданный товар',
    category: 'appliances',
    seller: 1,
    price: 499_000,
    stock: 0,
    images: 1,
    note: 'Нет в наличии: кнопка «В корзину» недоступна.',
  },
  {
    key: 'last-unit',
    title: 'Последний экземпляр',
    category: 'smartphones',
    seller: 0,
    price: 5_999_000,
    stock: 1,
    images: 1,
    note: 'Остаток 1 шт.: гонка за последнюю штуку.',
  },
  {
    key: 'draft',
    title: 'Черновик продавца (не виден на витрине)',
    category: 'laptops',
    seller: 0,
    price: 9_999_900,
    stock: 10,
    active: false,
    images: 1,
    note: 'Неактивный товар: виден только продавцу и админу в /admin.',
  },
  {
    key: 'no-image',
    title: 'Товар без фотографии',
    category: 'home',
    seller: 1,
    price: 150_000,
    stock: 7,
    images: 0,
    note: 'Без картинок: заглушка «Нет фото».',
  },
  {
    key: 'gallery',
    title: 'Товар с галереей из четырёх фото',
    category: 'clothes',
    seller: 3,
    price: 349_000,
    stock: 12,
    images: 4,
    note: 'Несколько картинок на странице товара.',
  },
  {
    key: 'long-title',
    title:
      'Очень длинное название товара, которое не помещается в одну строку карточки каталога и должно аккуратно обрезаться многоточием',
    category: 'books',
    seller: 2,
    price: 79_000,
    stock: 5,
    images: 1,
    note: 'Проверка обрезки длинных названий.',
  },
  {
    key: 'kopecks',
    title: 'Цена с копейками',
    category: 'home',
    seller: 1,
    price: 99_950,
    stock: 20,
    images: 1,
    note: '999,50 ₽ — формат копеек.',
  },
  {
    key: 'cheap',
    title: 'Самый дешёвый товар',
    category: 'home',
    seller: 1,
    price: 100,
    stock: 99,
    images: 1,
    note: '1 ₽.',
  },
  {
    key: 'expensive',
    title: 'Очень дорогой товар',
    category: 'laptops',
    seller: 0,
    price: 1_999_999_00,
    stock: 2,
    images: 1,
    note: '1 999 999 ₽ — разряды и итоги заказа.',
  },
  {
    key: 'special-chars',
    title: 'Кавычки "двойные" & <теги> — и эмодзи 🎁',
    category: 'sport',
    seller: 3,
    price: 123_400,
    stock: 9,
    images: 1,
    note: 'Спецсимволы в названии: экранирование.',
  },
  {
    key: 'max-qty',
    title: 'Товар с большим остатком (лимит 99 в корзине)',
    category: 'sport',
    seller: 3,
    price: 4_900,
    stock: 500,
    images: 1,
    note: 'Больше 99 шт. в корзину не положить.',
  },
]
