# Правила для агента

Проект — простой маркетплейс. Требования: `README.md`. Архитектура и план: `docs/ARCHITECTURE.md` — следуй им.

## Зафиксированные решения (не менять без согласования)
- Монорепо на pnpm workspaces: `apps/web` (Next.js + Payload 3), `apps/api` (NestJS).
- PostgreSQL — одна БД, схемы `payload` (web) и `app` (api). Redis — только сессии.
- Хостинг: весь стек в Docker Compose на ноутбуке владельца, доступ через VPN. Без nginx: наружу открыт только web (порт 3000), `/v1/*` проксируется в api через rewrites в `next.config`; api, postgres, redis — во внутренней сети compose. Перезапуск — `restart: unless-stopped`, Docker стартует вместе с системой.
- Запуск через Docker Compose. Node 22, TypeScript.
- MVP: каталог, пользователи и роли (buyer/seller/admin), корзина и заказы. Оплата — не в MVP. Бэкапов пока нет.

## Вопросы
- Если требование неясно или есть несколько разумных вариантов (архитектура, библиотека, схема данных) — остановись и спроси, не угадывай.
- Мелкие технические детали с общепринятым дефолтом решай сам и кратко упоминай в PR.

## Git-процесс
- Каждая задача — отдельная ветка от `main`: `feature/<кратко>`, `fix/<кратко>`, `chore/<кратко>`.
- По завершении — PR в `main` с описанием: что сделано, как проверить.
- Никогда не мержить в `main` и не пушить в `main` напрямую — только после код-ревью и явного разрешения владельца.
- Никаких `--force` push. Не коммитить `.env` и секреты.

## Перед PR
- Проверь, что изменения реально работают (запусти, что можно запустить), и напиши в PR, как проверял.

## Весь стек в Docker (как в «продакшене» на ноутбуке)
```
cp .env.example .env               # PAYLOAD_SECRET обязателен
docker compose up -d --build       # web :3000, остальное — во внутренней сети
docker compose ps                  # все должны быть healthy
```
Dockerfile'ы собираются из корня репо (контекст `.`). Изменил зависимости — проверь `docker compose build`.

## Локальный запуск (разработка)
```
cp .env.example .env
pnpm infra:up                     # postgres (localhost:5433) + redis (localhost:6380)
cp apps/web/.env.example apps/web/.env   # задать PAYLOAD_SECRET
pnpm --filter web migrate
pnpm dev:web                      # http://localhost:3000, админка /admin
cp apps/api/.env.example apps/api/.env
pnpm dev:api                      # http://localhost:4000/v1/health (и через web: :3000/v1/health)
pnpm infra:down
```

## Тестовые данные (сиды)
```
pnpm seed          # наполнить базу (идемпотентно; стек должен быть запущен)
pnpm seed:reset    # удалить ТОЛЬКО сид-данные
```
- Аккаунты: `admin@seed.local`, `seller1..5@seed.local`, `buyer1..12@seed.local`, пароль `seed12345`. **Для ручных проверок используй их**, а не создавай временных пользователей.
- 8 категорий, 120 товаров + 11 пограничных случаев (нет в наличии, черновик, без фото, галерея, длинное название, копейки, 1 ₽, 1 999 999 ₽, спецсимволы, последняя штука, остаток > 99), ~31 заказ во всех статусах, брошенные корзины.
- Код: `apps/web/src/seed/`. Каталог — через Payload Local API, заказы — через настоящий HTTP api (как покупатели). Данные детерминированы (`SEED_RANDOM`), объём — `SEED_PRODUCTS`.
- Сид-данные = всё, чем владеют аккаунты `@seed.local`. Реальные пользователи и их данные сид не трогает. Добавил коллекцию/таблицу — добавь её в сид и в `reset.ts`.

## Общие контракты: `packages/contracts` (`@marketplace/contracts`)
Всё, что должно совпадать в web и api, живёт **только здесь**, а не копируется:
- форматы ответов api (`CartView`, `Order`, …), статусы заказов и переходы (`NEXT_STATUS`, `canTransition`, `BUYER_CANCELLABLE`), подписи статусов;
- zod-схемы запросов (`checkoutSchema`, `addToCartSchema`, …) — api валидирует ими тело, форма в web — до отправки;
- ключи Redis сессий, имена cookie, лимиты (`MAX_QUANTITY_PER_LINE`, `GUEST_CART_TTL_DAYS`);
- `@marketplace/contracts/server` — только Node: внутренний токен (`internalToken`, `verifyInternalToken`). В клиентских компонентах не импортировать.

Пакет собирается в `dist` автоматически при `pnpm install`. Меняешь контракты — `pnpm build:contracts` (или `pnpm dev:contracts` в фоне), затем `pnpm typecheck`: TypeScript покажет все места в web и api, которые надо поправить.
Изменение `ORDER_STATUSES` требует миграции api (enum в Postgres).

## Payload
- Схема БД меняется только миграциями: после правки коллекций `pnpm --filter web migrate:create <name>`, затем `pnpm --filter web generate:types`. Auto-push выключен.
- Права доступа — в `apps/web/src/access`, тесты на них — `apps/web/tests/int/access.int.spec.ts`. Меняешь права — обнови тесты.
- Деньги — целые числа в копейках; показывать через `formatPrice` (`apps/web/src/lib/money.ts`).
- Витрина читает данные только через `src/lib/catalog.ts` (Local API с `overrideAccess: false` от имени текущего пользователя) — права Payload действуют и на витрине.

## api (NestJS 12, ESM)
- ESM: относительные импорты с расширением `.js` (`./foo.js`).
- БД — Drizzle, таблицы только в схеме `app` (`src/database/schema/`). После изменения схемы: `pnpm --filter api db:generate --name <name>`; миграции применяются при старте.
- В схему `payload` из api не писать: данные Payload — через его API.
- Авторизация в api: `@Auth()` / `@Auth('seller')` + `@CurrentUser()` из `src/auth/auth.decorators.ts`. Вход/выход — только в web (Payload). Подробно — `docs/ARCHITECTURE.md`, раздел «Аутентификация».
- `PAYLOAD_SECRET` у api и web обязан совпадать (в Docker берётся из корневого `.env`).
- Остатки товаров меняет только Payload (`apps/web/src/endpoints/stock.ts`); api вызывает его через `StockClient`. Не писать в `payload.products` из api.
- Страницы витрины ходят в api на сервере через `apiGet` (`src/lib/api.ts`, только server), браузерный код — через относительный `/v1/*`.
- Новые переменные окружения — добавлять в `src/config/env.ts` (zod) и `.env.example`.
