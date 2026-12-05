import { pgSchema } from 'drizzle-orm/pg-core';

/**
 * All tables of apps/api live in the Postgres schema "app".
 * The "payload" schema belongs to apps/web and must not be touched from here.
 * Cart and order tables are added in a later task.
 */
export const appSchema = pgSchema('app');
