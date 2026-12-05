import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray, type SQL } from 'drizzle-orm';

import type { AuthUser } from '../auth/auth.types.js';
import { CartService } from '../cart/cart.service.js';
import { CatalogClient } from '../catalog/catalog.client.js';
import {
  OutOfStockError,
  StockClient,
  type ReservedLine,
} from '../catalog/stock.client.js';
import { DRIZZLE } from '../database/database.constants.js';
import type { Database } from '../database/database.module.js';
import {
  cartItems,
  orderItems,
  orders,
  type OrderStatus,
} from '../database/schema/index.js';

export interface Contact {
  contactName: string;
  phone: string;
  address: string;
  comment?: string | null;
}

type OrderRow = typeof orders.$inferSelect;
type ItemRow = typeof orderItems.$inferSelect;
export type OrderView = OrderRow & { items: Omit<ItemRow, 'orderId'>[] };

/**
 * Status machine. Forward moves are made by the seller (or admin);
 * cancelling returns the stock to Payload.
 */
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly cart: CartService,
    private readonly catalog: CatalogClient,
    private readonly stock: StockClient,
  ) {}

  // ---------- checkout ----------

  /**
   * Cart -> orders (one per seller).
   * 1. reserve all stock atomically in Payload (all or nothing, prices frozen)
   * 2. insert orders + items and empty the cart in one DB transaction
   * 3. if step 2 fails, give the stock back
   */
  async checkout(user: AuthUser, contact: Contact): Promise<OrderView[]> {
    const { cartId } = await this.cart.resolve(
      { userId: user.id, guestCartId: null },
      true,
    );
    const lines = await this.cart.lines(cartId!);
    if (lines.length === 0) {
      throw new BadRequestException({
        error: 'cart_empty',
        message: 'Корзина пуста',
      });
    }

    let reserved: ReservedLine[];
    try {
      reserved = await this.stock.reserve(lines);
    } catch (err) {
      if (err instanceof OutOfStockError) {
        const product = (await this.catalog.getProducts([err.productId])).get(
          err.productId,
        );
        throw new ConflictException({
          error: 'out_of_stock',
          productId: err.productId,
          message: product
            ? `«${product.title}»: в наличии только ${product.stock} шт.`
            : 'Один из товаров больше не продаётся',
        });
      }
      throw err;
    }

    const bySeller = new Map<number, ReservedLine[]>();
    for (const line of reserved) {
      bySeller.set(line.sellerId, [
        ...(bySeller.get(line.sellerId) ?? []),
        line,
      ]);
    }

    try {
      const ids = await this.db.transaction(async (tx) => {
        const created: number[] = [];
        for (const [sellerId, items] of bySeller) {
          const [order] = await tx
            .insert(orders)
            .values({
              buyerId: user.id,
              sellerId,
              total: items.reduce((s, i) => s + i.price * i.quantity, 0),
              contactName: contact.contactName,
              phone: contact.phone,
              address: contact.address,
              comment: contact.comment || null,
            })
            .returning({ id: orders.id });
          await tx.insert(orderItems).values(
            items.map((i) => ({
              orderId: order.id,
              productId: i.productId,
              title: i.title,
              slug: i.slug,
              price: i.price,
              quantity: i.quantity,
            })),
          );
          created.push(order.id);
        }
        await tx.delete(cartItems).where(eq(cartItems.cartId, cartId!));
        return created;
      });
      return this.load(inArray(orders.id, ids));
    } catch (err) {
      await this.stock.release(reserved).catch((releaseErr: Error) =>
        // Stock stays reserved without an order: needs a manual fix in /admin.
        this.logger.error(
          `checkout failed AND stock release failed for ${JSON.stringify(reserved)}: ${releaseErr.message}`,
        ),
      );
      throw err;
    }
  }

  // ---------- reads ----------

  listForBuyer(buyerId: number) {
    return this.load(eq(orders.buyerId, buyerId));
  }

  /** Seller: own orders. Admin: everyone's. */
  listForSeller(user: AuthUser, status?: OrderStatus) {
    const conds: SQL[] = [];
    if (user.role !== 'admin') conds.push(eq(orders.sellerId, user.id));
    if (status) conds.push(eq(orders.status, status));
    return this.load(conds.length ? and(...conds) : undefined);
  }

  async getVisible(id: number, user: AuthUser): Promise<OrderView> {
    const [order] = await this.load(eq(orders.id, id));
    if (!order || !this.canSee(order, user)) {
      throw new NotFoundException();
    }
    return order;
  }

  private canSee(order: OrderRow, user: AuthUser) {
    return (
      user.role === 'admin' ||
      order.buyerId === user.id ||
      order.sellerId === user.id
    );
  }

  private async load(where: SQL | undefined): Promise<OrderView[]> {
    const rows = await this.db
      .select()
      .from(orders)
      .where(where)
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(200);
    if (rows.length === 0) return [];
    const items = await this.db
      .select()
      .from(orderItems)
      .where(
        inArray(
          orderItems.orderId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(orderItems.id);
    return rows.map((o) => ({
      ...o,
      items: items
        .filter((i) => i.orderId === o.id)
        .map((i) => ({
          id: i.id,
          productId: i.productId,
          title: i.title,
          slug: i.slug,
          price: i.price,
          quantity: i.quantity,
        })),
    }));
  }

  // ---------- status ----------

  /**
   * - buyer: may only cancel their own order while it is still "new"
   * - seller: any allowed move on their own orders
   * - admin: any allowed move
   */
  async changeStatus(
    id: number,
    user: AuthUser,
    status: OrderStatus,
  ): Promise<OrderView> {
    await this.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for('update');
      if (!order || !this.canSee(order, user)) throw new NotFoundException();

      const isSellerSide = user.role === 'admin' || order.sellerId === user.id;
      if (!isSellerSide) {
        // A buyer may only cancel, and only while the seller hasn't confirmed.
        if (order.buyerId !== user.id || status !== 'cancelled') {
          throw new ForbiddenException();
        }
        if (order.status !== 'new') {
          throw new ConflictException({
            error: 'too_late_to_cancel',
            message:
              'Заказ уже подтверждён продавцом — отменить его может только продавец',
          });
        }
      }

      if (!NEXT[order.status].includes(status)) {
        throw new ConflictException({
          error: 'invalid_transition',
          message: `Нельзя перевести заказ из «${order.status}» в «${status}»`,
        });
      }

      await tx.update(orders).set({ status }).where(eq(orders.id, id));

      if (status === 'cancelled') {
        const items = await tx
          .select({
            productId: orderItems.productId,
            quantity: orderItems.quantity,
          })
          .from(orderItems)
          .where(eq(orderItems.orderId, id));
        // Inside the transaction: if Payload can't take the stock back,
        // the cancellation is rolled back too and can simply be retried.
        await this.stock.release(items);
      }
    });
    return this.getVisible(id, user);
  }
}
