# web — витрина + CMS (Next.js + Payload 3)

- `/` — каталог: поиск `?q=`, категория `?category=<slug>`, страницы `?page=`
- `/products/<slug>` — страница товара
- `/login`, `/register` — вход и регистрация покупателей (Payload REST)
- `/admin` — админка Payload (только admin и seller)
- `/api/*` — REST API Payload, `/api/graphql` — GraphQL
- `/v1/*` — проксируется в `apps/api` (`API_INTERNAL_URL`)

## Запуск локально
```
pnpm infra:up                      # из корня репо: postgres + redis
cp apps/web/.env.example apps/web/.env   # и задать PAYLOAD_SECRET (openssl rand -hex 32)
pnpm --filter web migrate          # создать/обновить таблицы
pnpm dev:web                       # http://localhost:3000
```
Первый пользователь, созданный через `/admin`, автоматически становится **admin**.

## Коллекции и права
| Коллекция | Читать | Создавать | Менять / удалять |
|---|---|---|---|
| users | admin — всех, остальные — себя | все (регистрация, роль всегда `buyer`) | admin — всех, остальные — себя (роль меняет только admin) |
| categories | все | admin | admin |
| products | гости/покупатели — только `active`; seller — ещё свои черновики; admin — все | admin, seller (seller = автор) | admin или владелец |
| media | все | admin, seller | admin или владелец |

Цена товара хранится целым числом в **копейках** (`199900` = 1999,00 ₽).

## Тестовые данные
```
pnpm seed               # из корня: в Docker (картинки попадают в том media)
pnpm seed:reset         # удалить только сид-данные
pnpm --filter web seed [all|catalog|orders|reset]   # локально, картинки в apps/web/media
```
Аккаунты `*@seed.local` / `seed12345`. Подробнее — `src/seed/index.ts`.

## Миграции
Схема БД меняется **только миграциями** (auto-push выключен). Таблицы лежат в схеме `payload`.
```
pnpm --filter web migrate:create <name>   # после изменения коллекций
pnpm --filter web migrate                 # применить
```
В продакшене (`NODE_ENV=production`) миграции применяются автоматически при старте.

## Проверки
```
pnpm --filter web typecheck
pnpm --filter web lint
pnpm --filter web test     # интеграционные тесты прав доступа, нужна запущенная БД
```
