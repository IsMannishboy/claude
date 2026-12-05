# Правила для агента

Проект — простой маркетплейс. Требования: `README.md`. Архитектура и план: `docs/ARCHITECTURE.md` — следуй им.

## Зафиксированные решения (не менять без согласования)
- Монорепо на pnpm workspaces: `apps/web` (Next.js + Payload 3), `apps/api` (NestJS).
- PostgreSQL — одна БД, схемы `payload` (web) и `app` (api). Redis — только сессии.
- nginx НЕ используем: HTTPS, балансировку и рестарт даёт хостинг-провайдер. Наружу открыт только web; `/v1/*` проксируется в api через rewrites в `next.config`. api — внутренний сервис без публичного порта.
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

## Локальный запуск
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

## Payload
- Схема БД меняется только миграциями: после правки коллекций `pnpm --filter web migrate:create <name>`, затем `pnpm --filter web generate:types`. Auto-push выключен.
- Права доступа — в `apps/web/src/access`, тесты на них — `apps/web/tests/int/access.int.spec.ts`. Меняешь права — обнови тесты.
- Деньги — целые числа в копейках.

## api (NestJS 12, ESM)
- ESM: относительные импорты с расширением `.js` (`./foo.js`).
- БД — Drizzle, таблицы только в схеме `app` (`src/database/schema/`). После изменения схемы: `pnpm --filter api db:generate --name <name>`; миграции применяются при старте.
- В схему `payload` из api не писать: данные Payload — через его API.
- Новые переменные окружения — добавлять в `src/config/env.ts` (zod) и `.env.example`.
