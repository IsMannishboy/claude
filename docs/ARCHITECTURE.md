# Архитектура

Простой маркетплейс. Монорепо: два приложения на общей PostgreSQL, Redis для сессий. Всё работает в Docker Compose на одном ноутбуке, доступ — через VPN. Наружу открыт только web (порт 3000), nginx не используется.

```
                    Браузер
                       │
       ┌───────────────▼────────────────┐
       │  VPN → ноутбук, порт 3000       │
       │  (Docker Compose)               │
       └───────────────┬────────────────┘
                       │ все запросы
          ┌────────────▼┐  /v1/*   ┌──────────────┐
          │    web      ├─────────►│     api      │
          │  Next.js +  │ rewrites │   NestJS     │
          │  Payload 3  │          │ (внутренний) │
          │   :3000     │          │    :4000     │
          └─────┬───────┘          └──┬────────┬──┘
                │            │        │
          ┌─────▼────────────▼──┐  ┌──▼────┐
          │     PostgreSQL      │  │ Redis │
          │ схема payload │ app │  │сессии │
          └─────────────────────┘  └───────┘
```

## Сервисы

| Сервис | Путь | Отвечает за | Данные |
|---|---|---|---|
| **web** (`apps/web`, Next.js + Payload 3) | `/`, `/admin`, `/api` (публичный) | Витрина (каталог, товар, корзина, оформление), админка Payload, REST Payload | схема `payload`: users (роли buyer/seller/admin), categories, products, media |
| **api** (`apps/api`, NestJS 12 + Drizzle) | `/v1/*` (только через web, наружу не открыт) | Вход/выход с сессией в Redis (учётные данные проверяются через Payload), корзина, заказы | схема `app`: carts, cart_items, orders, order_items (цена фиксируется на момент заказа) |
| **postgres** | — | Основное хранилище, одна БД, у каждого сервиса своя схема | без бэкапов (пока) |
| **redis** | — | Только сессии | — |

## Структура репозитория

```
apps/web/          Next.js + Payload 3
apps/api/          NestJS
packages/contracts/ общие типы, статусы, zod-схемы, ключи (web + api)
infra/postgres/    init-скрипты БД (создание схем)
docker-compose.yml postgres, redis, web, api
docs/              документация
```

## План (MVP)

1. Монорепо + docker-compose (postgres, redis)
2. `apps/web`: Next.js + Payload 3, коллекции каталога
3. `apps/api`: NestJS, подключение к БД, health
4. Запуск всего стека в docker-compose (web публичный, api внутренний)
5. Вход и сессии в Redis
6. Каталог на витрине
7. Корзина и заказы

Оплата в MVP не входит.

## Почему без nginx
Шифрование даёт VPN, перезапуск упавших контейнеров — Docker (`restart: unless-stopped`), балансировка при одном ноутбуке не нужна. Единственная задача nginx в нашей схеме — маршрутизация по путям на одном домене (чтобы cookie сессии работала без CORS) — решается rewrites в Next.js: `/v1/:path*` → `http://api:4000/v1/:path*`. Если позже понадобятся rate limiting, кэш или отдача статики в обход Node — прокси можно добавить перед web, не меняя код приложений.

## Запуск (Docker Compose)

| Контейнер | Образ | Порт наружу | Данные |
|---|---|---|---|
| web | `apps/web/Dockerfile` (Next.js standalone) | `WEB_BIND:WEB_PORT` → 3000 | том `media` (картинки) |
| api | `apps/api/Dockerfile` | нет | — |
| postgres | `postgres:16-alpine` | `127.0.0.1:5433` (для локальных инструментов) | том `pgdata` |
| redis | `redis:7-alpine` | `127.0.0.1:6380` (для локальных инструментов) | том `redisdata` |

```
cp .env.example .env     # задать PAYLOAD_SECRET (openssl rand -hex 32) и POSTGRES_PASSWORD
docker compose up -d --build
```
Порядок старта: postgres, redis → api (миграции `app`) → web (миграции `payload`). Все сервисы с healthcheck и `restart: unless-stopped`.
Чтобы web был доступен только из VPN, задайте `WEB_BIND` = IP VPN-интерфейса ноутбука.

## Аутентификация (вариант A: один вход через Payload)

```
Браузер ──cookie payload-token──► web ──/v1/*──► api
                                                  │ 1. проверка подписи и срока JWT локально (HS256, ключ из PAYLOAD_SECRET)
                                                  │ 2. Redis: session:<sid> → пользователь
                                                  │ 3. промах → web /api/users/me → в Redis (TTL ≤ 5 мин, ≤ срока токена)
web: выход / изменение / удаление пользователя ──► удаляет user-sessions:<id> и все session:<sid> из Redis
```

- **Вход, выход, регистрация, сброс пароля** — только в web (Payload): `/api/users/login`, `/api/users/logout`, …
- **Источник истины** — сессии Payload (`payload.users_sessions`). Redis в api — кэш сессий: ускоряет проверку и не требует похода в web на каждый запрос.
- После выхода токен перестаёт работать в api **сразу** (кэш сбрасывается хуком `afterLogout`); смена роли применяется сразу (`afterChange`).
- Если Redis недоступен, api проверяет каждую сессию через web — медленнее, но работает.
- В api: `@Auth()` — нужен вход (401), `@Auth('seller', 'admin')` — нужна роль (403), `@CurrentUser()` — текущий пользователь. `GET /v1/auth/me` — кто я.

## Корзина и заказы

```
Браузер ──/v1/cart, /v1/orders──► web ──► api ──► app.carts, app.cart_items, app.orders, app.order_items
                                            │
                                            ├─ товары (цена, наличие): web /api/products (публично, только активные)
                                            └─ остатки: web /api/products/stock/reserve|release (внутренний, X-Internal-Token)
```

- **Корзина** — у пользователя (по `user_id`) или у гостя (cookie `cart_id`, httpOnly, 30 дней). При входе гостевая корзина сливается с корзиной аккаунта (количества складываются, максимум 99 на позицию). Брошенные гостевые корзины удаляются через 30 дней.
- **Оформление** (только после входа): остатки списываются в Payload **атомарно** (`UPDATE … WHERE stock >= qty` в одной транзакции, всё или ничего) → создаётся **по заказу на каждого продавца** с зафиксированными ценами и названиями → корзина очищается. Если запись заказа не удалась — остатки возвращаются.
- **Статусы**: `new → confirmed → shipped → delivered`, отмена из `new` и `confirmed`. Покупатель может отменить только `new`; продавец — свои заказы; админ — любые. Отмена возвращает остатки (ровно один раз).
- Внутренний токен = `sha256(PAYLOAD_SECRET + ":internal-api")`, отдельный секрет не нужен.

Страницы: `/cart`, `/checkout`, `/orders` (покупатель), `/seller/orders` (продавец/админ).
