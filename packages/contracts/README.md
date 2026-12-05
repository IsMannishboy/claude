# @marketplace/contracts

Контракты между `apps/web` и `apps/api` — то, что обязано совпадать у обоих.

| Модуль | Что | Кто использует |
|---|---|---|
| `api.ts` | типы ответов api: `CartView`, `CartLine`, `Order`, `OrderItem`, `ProductInfo`, `ApiErrorBody` | api отдаёт, web читает |
| `orders.ts` | `ORDER_STATUSES`, `NEXT_STATUS`, `canTransition`, `BUYER_CANCELLABLE`, `STATUS_LABEL` | api проверяет переходы, web рисует кнопки |
| `checkout.ts`, `cart.ts` | zod-схемы запросов, лимиты, имя cookie гостевой корзины | api валидирует, web проверяет форму до отправки |
| `sessions.ts` | ключи Redis кэша сессий, cookie Payload | api пишет кэш, web сбрасывает |
| `server.ts` (`@marketplace/contracts/server`) | внутренний токен api → web | **только Node** |

```
pnpm build:contracts     # собрать dist (делается и при pnpm install)
pnpm dev:contracts       # пересобирать при изменениях
pnpm --filter @marketplace/contracts test
```
