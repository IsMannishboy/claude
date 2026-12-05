# Архитектура

Простой маркетплейс. Монорепо: два приложения на общей PostgreSQL, Redis для сессий, nginx как единая точка входа.

```
                    Браузер
                       │
                 ┌─────▼─────┐
                 │   nginx   │
                 └─┬───────┬─┘
     /, /admin, /api│       │ /v1/*
          ┌─────────▼──┐  ┌─▼────────────┐
          │    web     │  │     api      │
          │  Next.js + │  │   NestJS     │
          │  Payload 3 │  │              │
          │   :3000    │  │    :4000     │
          └─────┬──────┘  └──┬────────┬──┘
                │            │        │
          ┌─────▼────────────▼──┐  ┌──▼────┐
          │     PostgreSQL      │  │ Redis │
          │ схема payload │ app │  │сессии │
          └─────────────────────┘  └───────┘
```

## Сервисы

| Сервис | Путь | Отвечает за | Данные |
|---|---|---|---|
| **web** (`apps/web`) | `/`, `/admin`, `/api` | Витрина (каталог, товар, корзина, оформление), админка Payload, REST Payload | схема `payload`: users (роли buyer/seller/admin), categories, products, media |
| **api** (`apps/api`) | `/v1/*` | Вход/выход с сессией в Redis (учётные данные проверяются через Payload), корзина, заказы | схема `app`: carts, cart_items, orders, order_items (цена фиксируется на момент заказа) |
| **postgres** | — | Основное хранилище, одна БД, у каждого сервиса своя схема | без бэкапов (пока) |
| **redis** | — | Только сессии | — |
| **nginx** | `:80` (локально `:8080`) | Reverse proxy, маршрутизация по путям | — |

## Структура репозитория

```
apps/web/          Next.js + Payload 3
apps/api/          NestJS
infra/nginx/       конфиг nginx
infra/postgres/    init-скрипты БД (создание схем)
docker-compose.yml postgres, redis, web, api, nginx
docs/              документация
```

## План (MVP)

1. Монорепо + docker-compose (postgres, redis)
2. `apps/web`: Next.js + Payload 3, коллекции каталога
3. `apps/api`: NestJS, подключение к БД, health
4. nginx и запуск всего стека
5. Вход и сессии в Redis
6. Каталог на витрине
7. Корзина и заказы

Оплата в MVP не входит.
