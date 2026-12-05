import { ORDER_STATUSES, type OrderStatus } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgSchema,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * All tables of apps/api live in the Postgres schema "app".
 * The "payload" schema belongs to apps/web and must not be touched from here.
 * Product/user ids below reference Payload rows by value (no cross-schema FKs).
 */
export const appSchema = pgSchema('app');

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/**
 * A cart belongs either to a logged-in user (userId) or to a guest,
 * identified only by its unguessable id stored in the `cart_id` cookie.
 */
export const carts = appSchema.table(
  'carts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: integer('user_id').unique(),
    ...timestamps,
  },
  (t) => [index('carts_updated_at_idx').on(t.updatedAt)],
);

export const cartItems = appSchema.table(
  'cart_items',
  {
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    productId: integer('product_id').notNull(),
    quantity: integer('quantity').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.cartId, t.productId] }),
    check('cart_items_quantity_positive', sql`${t.quantity} > 0`),
  ],
);

// Values come from the shared contract; changing them requires a migration.
export const orderStatus = appSchema.enum('order_status', ORDER_STATUSES);
export type { OrderStatus };

/** One order per seller: a checkout with items from 2 sellers creates 2 orders. */
export const orders = appSchema.table(
  'orders',
  {
    id: serial('id').primaryKey(),
    buyerId: integer('buyer_id').notNull(),
    sellerId: integer('seller_id').notNull(),
    status: orderStatus('status').notNull().default('new'),
    /** kopecks */
    total: integer('total').notNull(),
    contactName: text('contact_name').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    comment: text('comment'),
    ...timestamps,
  },
  (t) => [
    index('orders_buyer_idx').on(t.buyerId, t.createdAt),
    index('orders_seller_idx').on(t.sellerId, t.createdAt),
    check('orders_total_non_negative', sql`${t.total} >= 0`),
  ],
);

/** Snapshot of what was bought: title and price are frozen at checkout. */
export const orderItems = appSchema.table(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: integer('product_id').notNull(),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    /** kopecks, per unit */
    price: integer('price').notNull(),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    index('order_items_order_idx').on(t.orderId),
    check('order_items_quantity_positive', sql`${t.quantity} > 0`),
  ],
);
