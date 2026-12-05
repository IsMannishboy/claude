# api — бизнес-логика (NestJS 12)

Внутренний сервис: наружу не открыт, браузер ходит в него через web (`/v1/*` → `API_INTERNAL_URL`).

- Все маршруты под префиксом `/v1`
- `GET /v1/health` — 200, если отвечают Postgres и Redis, иначе 503
- БД: Drizzle ORM, свои таблицы только в схеме `app` (схему `payload` не трогаем)
- Redis: ioredis (сессии — в следующих задачах)
- Конфиг: переменные окружения проверяются при старте (`src/config/env.ts`), с ошибкой — приложение не стартует

## Запуск локально
```
pnpm infra:up                              # из корня: postgres + redis
cp apps/api/.env.example apps/api/.env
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
pnpm --filter api test        # e2e на /v1/health, нужна запущенная инфраструктура
```
