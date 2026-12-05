# api — бизнес-логика (NestJS 12)

Внутренний сервис: наружу не открыт, браузер ходит в него через web (`/v1/*` → `API_INTERNAL_URL`).

- Все маршруты под префиксом `/v1`
- `GET /v1/health` — 200, если отвечают Postgres и Redis, иначе 503
- Корзина: `GET /v1/cart`, `POST /v1/cart/items {productId, quantity}`, `PUT|DELETE /v1/cart/items/:productId`, `DELETE /v1/cart` (гости — по cookie `cart_id`)
- Заказы: `POST /v1/orders` (оформление), `GET /v1/orders`, `GET /v1/orders/:id`, `POST /v1/orders/:id/cancel`, `PATCH /v1/orders/:id/status`, `GET /v1/seller/orders?status=`
- БД: Drizzle ORM, свои таблицы только в схеме `app` (схему `payload` не трогаем)
- Redis: ioredis, кэш сессий Payload (`session:<sid>`)
- Авторизация: тот же вход, что в web (cookie `payload-token`); `GET /v1/auth/me`; `@Auth()`, `@Auth('seller')`, `@CurrentUser()`
- Конфиг: переменные окружения проверяются при старте (`src/config/env.ts`), с ошибкой — приложение не стартует

## Запуск локально
```
pnpm infra:up                              # из корня: postgres + redis
cp apps/api/.env.example apps/api/.env       # PAYLOAD_SECRET = такой же, как в apps/web/.env
pnpm dev:api                               # http://localhost:4000/v1/health
```

## Миграции (Drizzle)
Таблицы описываются в `src/database/schema/`, миграции лежат в `drizzle/`.
```
pnpm --filter api db:generate --name <name>   # после изменения схемы
pnpm --filter api db:migrate                  # применить вручную (необязательно)
```
Миграции применяются **автоматически при каждом старте** приложения (идемпотентно).
Служебная таблица: `app.__drizzle_migrations`.

## Проверки
```
pnpm --filter api typecheck
pnpm --filter api lint
pnpm --filter api test        # e2e: health + авторизация, нужна запущенная инфраструктура
```
