-- Runs once, on first start of an empty postgres volume.
-- Each service owns its own schema in the shared database:
--   payload -> apps/web (Payload 3: users, categories, products, media)
--   app     -> apps/api (NestJS: carts, orders)
CREATE SCHEMA IF NOT EXISTS payload;
CREATE SCHEMA IF NOT EXISTS app;
