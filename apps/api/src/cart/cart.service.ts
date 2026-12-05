import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';

import { CatalogClient, type ProductInfo } from '../catalog/catalog.client.js';
import { DRIZZLE } from '../database/database.constants.js';
import type { Database } from '../database/database.module.js';
import { cartItems, carts } from '../database/schema/index.js';

export const MAX_QUANTITY_PER_LINE = 99;
const GUEST_CART_TTL_DAYS = 30;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CartLine {
  productId: number;
  quantity: number;
  /** null when the product was deleted or deactivated */
  product: ProductInfo | null;
  /** false: cannot be ordered as is (gone, or not enough stock) */
  available: boolean;
  /** kopecks; 0 for unavailable lines */
  lineTotal: number;
}

export interface CartView {
  items: CartLine[];
  /** number of units across available lines */
  count: number;
  /** kopecks, available lines only */
  total: number;
}

/** Who is asking: a user, a guest with a cart cookie, or a fresh guest. */
export interface CartOwner {
  userId: number | null;
  guestCartId: string | null;
}

export interface ResolvedCart {
  cartId: string | null;
  /** Set when a new guest cart was created: the caller must set the cookie. */
  newGuestCartId?: string;
  /** Set when the guest cart was merged into the user's cart: clear the cookie. */
  clearGuestCookie?: boolean;
}

const EMPTY: CartView = { items: [], count: 0, total: 0 };

@Injectable()
export class CartService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CartService.name);
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly catalog: CatalogClient,
  ) {}

  // ---------- resolution ----------

  /**
   * Find (or, with `create`, make) the cart for this request.
   * A logged-in user with a leftover guest cart gets it merged into their own.
   */
  async resolve(owner: CartOwner, create: boolean): Promise<ResolvedCart> {
    const guestId =
      owner.guestCartId && UUID_RE.test(owner.guestCartId)
        ? owner.guestCartId
        : null;

    if (owner.userId !== null) {
      const cartId = await this.userCartId(owner.userId);
      if (guestId) {
        await this.mergeGuestCart(guestId, cartId);
        return { cartId, clearGuestCookie: true };
      }
      return { cartId };
    }

    if (guestId) {
      const [cart] = await this.db
        .select({ id: carts.id })
        .from(carts)
        .where(and(eq(carts.id, guestId), isNull(carts.userId)));
      if (cart) return { cartId: cart.id };
    }
    if (!create) return { cartId: null };
    const [cart] = await this.db
      .insert(carts)
      .values({})
      .returning({ id: carts.id });
    return { cartId: cart.id, newGuestCartId: cart.id };
  }

  private async userCartId(userId: number): Promise<string> {
    // Upsert: concurrent first requests of a user must not create two carts.
    const [cart] = await this.db
      .insert(carts)
      .values({ userId })
      .onConflictDoUpdate({ target: carts.userId, set: { userId } })
      .returning({ id: carts.id });
    return cart.id;
  }

  private async mergeGuestCart(guestId: string, userCartId: string) {
    await this.db.transaction(async (tx) => {
      const [guest] = await tx
        .select({ id: carts.id })
        .from(carts)
        .where(and(eq(carts.id, guestId), isNull(carts.userId)))
        .for('update');
      if (!guest) return;
      // Sum quantities of products present in both carts, capped per line.
      await tx.execute(sql`
        INSERT INTO "app"."cart_items" ("cart_id", "product_id", "quantity")
        SELECT ${userCartId}::uuid, "product_id", "quantity"
          FROM "app"."cart_items" WHERE "cart_id" = ${guestId}::uuid
        ON CONFLICT ("cart_id", "product_id") DO UPDATE
          SET "quantity" = LEAST(
            "app"."cart_items"."quantity" + EXCLUDED."quantity",
            ${MAX_QUANTITY_PER_LINE})`);
      await tx.delete(carts).where(eq(carts.id, guestId));
      await tx
        .update(carts)
        .set({ updatedAt: new Date() })
        .where(eq(carts.id, userCartId));
    });
  }

  // ---------- reads ----------

  async view(cartId: string | null): Promise<CartView> {
    if (!cartId) return EMPTY;
    const rows = await this.db
      .select({
        productId: cartItems.productId,
        quantity: cartItems.quantity,
      })
      .from(cartItems)
      .where(eq(cartItems.cartId, cartId))
      .orderBy(cartItems.addedAt);
    if (rows.length === 0) return EMPTY;

    const products = await this.catalog.getProducts(
      rows.map((r) => r.productId),
    );
    const items = rows.map((r): CartLine => {
      const product = products.get(r.productId) ?? null;
      const available = !!product && product.stock >= r.quantity;
      return {
        ...r,
        product,
        available,
        lineTotal: available ? product.price * r.quantity : 0,
      };
    });
    return {
      items,
      count: items.reduce((n, i) => n + (i.available ? i.quantity : 0), 0),
      total: items.reduce((n, i) => n + i.lineTotal, 0),
    };
  }

  /** Raw lines for checkout. */
  async lines(cartId: string) {
    return this.db
      .select({
        productId: cartItems.productId,
        quantity: cartItems.quantity,
      })
      .from(cartItems)
      .where(eq(cartItems.cartId, cartId));
  }

  // ---------- writes ----------

  /** Add `quantity` units (on top of what is already in the cart). */
  async add(cartId: string, productId: number, quantity: number) {
    const [existing] = await this.db
      .select({ quantity: cartItems.quantity })
      .from(cartItems)
      .where(
        and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)),
      );
    await this.set(cartId, productId, (existing?.quantity ?? 0) + quantity);
  }

  /** Set the exact quantity of a line; 0 removes it. */
  async set(cartId: string, productId: number, quantity: number) {
    if (quantity <= 0) return this.remove(cartId, productId);
    if (quantity > MAX_QUANTITY_PER_LINE) {
      throw new ConflictException({
        error: 'too_many',
        message: `Не больше ${MAX_QUANTITY_PER_LINE} шт. одного товара`,
      });
    }
    const product = (await this.catalog.getProducts([productId])).get(
      productId,
    );
    if (!product) {
      throw new NotFoundException({
        error: 'product_unavailable',
        message: 'Товар не найден или снят с продажи',
      });
    }
    if (product.stock < quantity) {
      throw new ConflictException({
        error: 'not_enough_stock',
        message: `В наличии только ${product.stock} шт.`,
        stock: product.stock,
      });
    }
    await this.db
      .insert(cartItems)
      .values({ cartId, productId, quantity })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.productId],
        set: { quantity },
      });
    await this.touch(cartId);
  }

  async remove(cartId: string, productId: number) {
    await this.db
      .delete(cartItems)
      .where(
        and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)),
      );
    await this.touch(cartId);
  }

  async clear(cartId: string) {
    await this.db.delete(cartItems).where(eq(cartItems.cartId, cartId));
    await this.touch(cartId);
  }

  private async touch(cartId: string) {
    await this.db
      .update(carts)
      .set({ updatedAt: new Date() })
      .where(eq(carts.id, cartId));
  }

  // ---------- housekeeping ----------

  onModuleInit() {
    const run = () =>
      this.deleteStaleGuestCarts().catch((err: Error) =>
        this.logger.warn(`guest cart cleanup failed: ${err.message}`),
      );
    void run();
    this.cleanupTimer = setInterval(run, 24 * 60 * 60 * 1000);
    this.cleanupTimer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.cleanupTimer);
  }

  /** Guest carts untouched for 30 days are abandoned. */
  async deleteStaleGuestCarts(): Promise<number> {
    const cutoff = new Date(Date.now() - GUEST_CART_TTL_DAYS * 86_400_000);
    const deleted = await this.db
      .delete(carts)
      .where(and(isNull(carts.userId), lt(carts.updatedAt, cutoff)))
      .returning({ id: carts.id });
    if (deleted.length) {
      this.logger.log(`deleted ${deleted.length} stale guest carts`);
    }
    return deleted.length;
  }
}
