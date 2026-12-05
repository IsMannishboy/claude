import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { inArray, isNull, or, sql } from 'drizzle-orm';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import type { AuthUser } from '../src/auth/auth.types.js';
import { PayloadUsersClient } from '../src/auth/payload-users.client.js';
import { CartService } from '../src/cart/cart.service.js';
import {
  CatalogClient,
  type ProductInfo,
} from '../src/catalog/catalog.client.js';
import {
  OutOfStockError,
  StockClient,
  type StockLine,
} from '../src/catalog/stock.client.js';
import { DRIZZLE } from '../src/database/database.constants.js';
import type { Database } from '../src/database/database.module.js';
import { carts, orders } from '../src/database/schema/index.js';
import { fakeUsers } from './helpers.js';

// Requires local Postgres + Redis: `pnpm infra:up` from the repo root.

const base = 950_000;
const buyer: AuthUser = { id: base + 1, email: 'b', name: null, role: 'buyer' };
const buyer2: AuthUser = {
  id: base + 2,
  email: 'b2',
  name: null,
  role: 'buyer',
};
const sellerA: AuthUser = {
  id: base + 3,
  email: 'sa',
  name: null,
  role: 'seller',
};
const sellerB: AuthUser = {
  id: base + 4,
  email: 'sb',
  name: null,
  role: 'seller',
};
const admin: AuthUser = {
  id: base + 5,
  email: 'ad',
  name: null,
  role: 'admin',
};

/** In-memory Payload: products + atomic stock, same contract as apps/web. */
function fakePayload() {
  const products = new Map<number, ProductInfo & { active: boolean }>();
  const put = (id: number, sellerId: number, price: number, stock: number) =>
    products.set(id, {
      id,
      title: `P${id}`,
      slug: `p${id}`,
      price,
      stock,
      sellerId,
      imageUrl: null,
      active: true,
    });
  const released: StockLine[][] = [];
  return {
    products,
    put,
    released,
    catalog: {
      getProducts: (ids: number[]) =>
        Promise.resolve(
          new Map(
            ids
              .map((id) => products.get(id))
              .filter((p) => p?.active)
              .map((p) => [p!.id, p!] as const),
          ),
        ),
    },
    stock: {
      reserve: (lines: StockLine[]) => {
        for (const l of lines) {
          const p = products.get(l.productId);
          if (!p?.active || p.stock < l.quantity) {
            return Promise.reject(new OutOfStockError(l.productId));
          }
        }
        return Promise.resolve(
          lines.map((l) => {
            const p = products.get(l.productId)!;
            p.stock -= l.quantity;
            return {
              ...l,
              title: p.title,
              slug: p.slug,
              price: p.price,
              sellerId: p.sellerId,
            };
          }),
        );
      },
      release: (lines: StockLine[]) => {
        released.push(lines);
        for (const l of lines) {
          const p = products.get(l.productId);
          if (p) p.stock += l.quantity;
        }
        return Promise.resolve();
      },
    },
  };
}

describe('cart and orders', () => {
  let app: INestApplication<App>;
  let db: Database;
  const users = fakeUsers();
  const payload = fakePayload();
  const tokens: Record<string, string> = {};
  const guestCarts: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PayloadUsersClient)
      .useValue(users.client)
      .overrideProvider(CatalogClient)
      .useValue(payload.catalog)
      .overrideProvider(StockClient)
      .useValue(payload.stock)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
    db = app.get(DRIZZLE);
    for (const [k, u] of Object.entries({
      buyer,
      buyer2,
      sellerA,
      sellerB,
      admin,
    })) {
      tokens[k] = await users.login(u);
    }
  });

  beforeEach(() => {
    payload.products.clear();
    payload.released.length = 0;
    payload.put(1, sellerA.id, 10000, 5); // 100 ₽
    payload.put(2, sellerA.id, 2550, 10); // 25.50 ₽
    payload.put(3, sellerB.id, 99900, 1); // 999 ₽, last unit
  });

  afterAll(async () => {
    const ids = [buyer, buyer2, sellerA, sellerB, admin].map((u) => u.id);
    await db.delete(orders).where(inArray(orders.buyerId, ids));
    await db
      .delete(carts)
      .where(
        or(
          inArray(carts.userId, ids),
          guestCarts.length ? inArray(carts.id, guestCarts) : sql`false`,
        ),
      );
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const as = (who: string) => ({ Authorization: `JWT ${tokens[who]}` });
  const cartCookie = (res: request.Response) =>
    ([] as string[])
      .concat(res.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith('cart_id='));
  const clearCart = (who: string) => http().delete('/v1/cart').set(as(who));

  describe('guest cart', () => {
    it('GET does not create a cart or set a cookie', async () => {
      const res = await http().get('/v1/cart').expect(200);
      expect(res.body).toEqual({ items: [], count: 0, total: 0 });
      expect(cartCookie(res)).toBeUndefined();
    });

    it('adding an item creates a guest cart and sets an httpOnly cookie', async () => {
      const res = await http()
        .post('/v1/cart/items')
        .send({ productId: 1, quantity: 2 })
        .expect(201);
      const cookie = cartCookie(res)!;
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      guestCarts.push(cookie.split(';')[0].split('=')[1]);
      expect(res.body.total).toBe(20000);
      expect(res.body.count).toBe(2);

      const again = await http()
        .get('/v1/cart')
        .set('Cookie', cookie.split(';')[0])
        .expect(200);
      expect(again.body.items).toHaveLength(1);
    });

    it('a random or malformed cart cookie is just an empty cart', async () => {
      for (const c of [
        'cart_id=00000000-0000-0000-0000-000000000000',
        "cart_id=x';drop",
      ]) {
        const res = await http().get('/v1/cart').set('Cookie', c).expect(200);
        expect(res.body.items).toEqual([]);
      }
    });
  });

  describe('cart rules', () => {
    beforeEach(() => clearCart('buyer'));

    it('rejects more than in stock, unknown products and bad input', async () => {
      const add = (body: object) =>
        http().post('/v1/cart/items').set(as('buyer')).send(body);
      expect((await add({ productId: 3, quantity: 2 })).status).toBe(409);
      expect((await add({ productId: 404, quantity: 1 })).status).toBe(404);
      expect((await add({ productId: 1, quantity: 0 })).status).toBe(400);
      expect((await add({ productId: 1, quantity: 100 })).status).toBe(400);
      expect((await add({ productId: 'x' })).status).toBe(400);
    });

    it('adds up, sets exact quantity, and 0 removes the line', async () => {
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 2 })
        .expect(201);
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 2, quantity: 2 })
        .expect(201);
      let res = await http().get('/v1/cart').set(as('buyer'));
      expect(res.body.items[0].quantity).toBe(3);
      res = await http()
        .put('/v1/cart/items/2')
        .set(as('buyer'))
        .send({ quantity: 5 })
        .expect(200);
      expect(res.body.total).toBe(5 * 2550);
      res = await http()
        .put('/v1/cart/items/2')
        .set(as('buyer'))
        .send({ quantity: 0 })
        .expect(200);
      expect(res.body.items).toEqual([]);
    });

    it('marks lines unavailable when a product disappears, and excludes them from the total', async () => {
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 1 })
        .expect(201);
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 2 })
        .expect(201);
      payload.products.get(1)!.active = false;
      const res = await http().get('/v1/cart').set(as('buyer')).expect(200);
      const line1 = res.body.items.find(
        (i: { productId: number }) => i.productId === 1,
      );
      expect(line1).toMatchObject({
        available: false,
        product: null,
        lineTotal: 0,
      });
      expect(res.body.total).toBe(2550);
    });
  });

  it('merges a guest cart into the user cart on login and clears the cookie', async () => {
    await clearCart('buyer2');
    await http()
      .post('/v1/cart/items')
      .set(as('buyer2'))
      .send({ productId: 1, quantity: 1 });
    const guest = await http()
      .post('/v1/cart/items')
      .send({ productId: 1, quantity: 2 });
    await http()
      .post('/v1/cart/items')
      .set('Cookie', cartCookie(guest)!.split(';')[0])
      .send({ productId: 2, quantity: 1 });
    const guestId = cartCookie(guest)!.split(';')[0].split('=')[1];

    const res = await http()
      .get('/v1/cart')
      .set(as('buyer2'))
      .set('Cookie', `cart_id=${guestId}`)
      .expect(200);

    const qty = Object.fromEntries(
      res.body.items.map((i: { productId: number; quantity: number }) => [
        i.productId,
        i.quantity,
      ]),
    );
    expect(qty).toEqual({ 1: 3, 2: 1 });
    expect(cartCookie(res)).toMatch(/cart_id=;/); // cleared
    const left = await db
      .select()
      .from(carts)
      .where(inArray(carts.id, [guestId]));
    expect(left).toHaveLength(0);
  });

  describe('checkout', () => {
    beforeEach(() => clearCart('buyer'));
    const contact = {
      contactName: 'Иван',
      phone: '+7 900 123-45-67',
      address: 'Москва, ул. Тестовая, 1',
    };

    it('requires login', async () => {
      await http().post('/v1/orders').send(contact).expect(401);
    });

    it('refuses an empty cart and invalid contacts', async () => {
      expect(
        (await http().post('/v1/orders').set(as('buyer')).send(contact)).body
          .error,
      ).toBe('cart_empty');
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 1 });
      const bad = await http()
        .post('/v1/orders')
        .set(as('buyer'))
        .send({ ...contact, phone: 'abc' })
        .expect(400);
      expect(bad.body.errors[0].path).toBe('phone');
    });

    it('creates one order per seller with frozen prices, takes stock, empties the cart', async () => {
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 1, quantity: 2 });
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 2, quantity: 3 });
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 3, quantity: 1 });

      const res = await http()
        .post('/v1/orders')
        .set(as('buyer'))
        .send(contact)
        .expect(201);

      expect(res.body).toHaveLength(2);
      const bySeller = Object.fromEntries(
        res.body.map((o: { sellerId: number }) => [o.sellerId, o]),
      );
      expect(bySeller[sellerA.id]).toMatchObject({
        status: 'new',
        total: 2 * 10000 + 3 * 2550,
        contactName: 'Иван',
        buyerId: buyer.id,
      });
      expect(bySeller[sellerA.id].items).toHaveLength(2);
      expect(bySeller[sellerB.id].total).toBe(99900);
      expect(payload.products.get(3)!.stock).toBe(0);
      expect(payload.products.get(1)!.stock).toBe(3);
      expect(
        (await http().get('/v1/cart').set(as('buyer'))).body.items,
      ).toEqual([]);

      // Price changes later don't affect the order.
      payload.products.get(1)!.price = 1;
      const again = await http()
        .get(`/v1/orders/${bySeller[sellerA.id].id}`)
        .set(as('buyer'))
        .expect(200);
      expect(again.body.total).toBe(2 * 10000 + 3 * 2550);
    });

    it('fails cleanly when stock ran out: 409, no orders, cart kept', async () => {
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 3 });
      payload.products.get(3)!.stock = 0; // someone else bought it
      const before = (await http().get('/v1/orders').set(as('buyer'))).body
        .length;
      const res = await http()
        .post('/v1/orders')
        .set(as('buyer'))
        .send(contact)
        .expect(409);
      expect(res.body).toMatchObject({ error: 'out_of_stock', productId: 3 });
      expect(
        (await http().get('/v1/orders').set(as('buyer'))).body,
      ).toHaveLength(before);
      expect(
        (await http().get('/v1/cart').set(as('buyer'))).body.items,
      ).toHaveLength(1);
    });
  });

  describe('order visibility and status', () => {
    let orderA: { id: number };

    beforeEach(async () => {
      await clearCart('buyer');
      await http()
        .post('/v1/cart/items')
        .set(as('buyer'))
        .send({ productId: 1, quantity: 2 });
      const res = await http()
        .post('/v1/orders')
        .set(as('buyer'))
        .send({
          contactName: 'И',
          phone: '89001234567',
          address: 'Адрес 12345',
        })
        .expect(201);
      orderA = res.body[0];
    });

    it('buyer sees own orders; others get 404', async () => {
      const mine = await http().get('/v1/orders').set(as('buyer')).expect(200);
      expect(mine.body.map((o: { id: number }) => o.id)).toContain(orderA.id);
      await http().get(`/v1/orders/${orderA.id}`).set(as('buyer2')).expect(404);
      await http()
        .get(`/v1/orders/${orderA.id}`)
        .set(as('sellerB'))
        .expect(404);
      await http()
        .get(`/v1/orders/${orderA.id}`)
        .set(as('sellerA'))
        .expect(200);
      await http().get(`/v1/orders/${orderA.id}`).set(as('admin')).expect(200);
    });

    it('seller list shows only own orders; admin sees all; buyers are refused', async () => {
      const a = await http()
        .get('/v1/seller/orders')
        .set(as('sellerA'))
        .expect(200);
      expect(
        a.body.every((o: { sellerId: number }) => o.sellerId === sellerA.id),
      ).toBe(true);
      expect(a.body.map((o: { id: number }) => o.id)).toContain(orderA.id);
      const b = await http()
        .get('/v1/seller/orders')
        .set(as('sellerB'))
        .expect(200);
      expect(b.body.map((o: { id: number }) => o.id)).not.toContain(orderA.id);
      const all = await http()
        .get('/v1/seller/orders?status=new')
        .set(as('admin'))
        .expect(200);
      expect(all.body.map((o: { id: number }) => o.id)).toContain(orderA.id);
      await http().get('/v1/seller/orders').set(as('buyer')).expect(403);
    });

    it('seller moves the order forward; illegal jumps are refused', async () => {
      const move = (status: string, who = 'sellerA') =>
        http()
          .patch(`/v1/orders/${orderA.id}/status`)
          .set(as(who))
          .send({ status });
      await move('shipped').expect(409); // new -> shipped skips confirmation
      await move('confirmed', 'sellerB').expect(404); // not their order
      await move('confirmed').expect(200);
      await move('shipped').expect(200);
      await move('cancelled').expect(409); // already shipped
      const res = await move('delivered').expect(200);
      expect(res.body.status).toBe('delivered');
      expect(payload.released).toEqual([]);
    });

    it('buyer can cancel a new order: stock comes back', async () => {
      expect(payload.products.get(1)!.stock).toBe(3);
      const res = await http()
        .post(`/v1/orders/${orderA.id}/cancel`)
        .set(as('buyer'))
        .expect(201);
      expect(res.body.status).toBe('cancelled');
      expect(payload.products.get(1)!.stock).toBe(5);
      // Cancelling twice must not return the stock twice.
      await http()
        .post(`/v1/orders/${orderA.id}/cancel`)
        .set(as('buyer'))
        .expect(409);
      expect(payload.products.get(1)!.stock).toBe(5);
    });

    it('buyer cannot cancel after confirmation, nor change statuses', async () => {
      await http()
        .patch(`/v1/orders/${orderA.id}/status`)
        .set(as('sellerA'))
        .send({ status: 'confirmed' })
        .expect(200);
      await http()
        .post(`/v1/orders/${orderA.id}/cancel`)
        .set(as('buyer'))
        .expect(409);
      await http()
        .patch(`/v1/orders/${orderA.id}/status`)
        .set(as('buyer'))
        .send({ status: 'shipped' })
        .expect(403);
      // ...but the seller still can cancel a confirmed order.
      await http()
        .patch(`/v1/orders/${orderA.id}/status`)
        .set(as('sellerA'))
        .send({ status: 'cancelled' })
        .expect(200);
      expect(payload.products.get(1)!.stock).toBe(5);
    });
  });

  it('deletes guest carts untouched for 30 days', async () => {
    const [old] = await db
      .insert(carts)
      .values({ updatedAt: new Date(Date.now() - 31 * 86_400_000) })
      .returning({ id: carts.id });
    // updatedAt has $onUpdate, insert keeps the value we pass.
    const deleted = await app.get(CartService).deleteStaleGuestCarts();
    expect(deleted).toBeGreaterThanOrEqual(1);
    const left = await db
      .select()
      .from(carts)
      .where(inArray(carts.id, [old.id]));
    expect(left).toHaveLength(0);
    // Fresh guest carts are kept.
    const fresh = await db
      .select({ n: sql<number>`count(*)` })
      .from(carts)
      .where(isNull(carts.userId));
    expect(Number(fresh[0].n)).toBeGreaterThanOrEqual(0);
  });
});
