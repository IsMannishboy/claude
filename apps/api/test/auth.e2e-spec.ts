import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { SignJWT } from 'jose';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { Auth, CurrentUser } from '../src/auth/auth.decorators.js';
import type { AuthUser } from '../src/auth/auth.types.js';
import { PayloadUsersClient } from '../src/auth/payload-users.client.js';
import { sessionKey, userSessionsKey } from '../src/auth/session-cache.js';
import { REDIS } from '../src/redis/redis.constants.js';

// Requires local Redis + Postgres: `pnpm infra:up` from the repo root.

const SECRET = process.env.PAYLOAD_SECRET!;
const key = new TextEncoder().encode(
  createHash('sha256').update(SECRET).digest('hex').slice(0, 32),
);

/** Same shape Payload signs: { id, collection, sid } + iat/exp, HS256. */
async function payloadToken(
  claims: Record<string, unknown>,
  opts: { key?: Uint8Array; expiresIn?: string } = {},
) {
  return new SignJWT({ collection: 'users', ...claims })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? '2h')
    .sign(opts.key ?? key);
}

@Controller('test-only')
class SellerOnlyController {
  @Get('seller')
  @Auth('seller', 'admin')
  seller(@CurrentUser() user: AuthUser) {
    return { ok: true, id: user.id };
  }
}

describe('auth (Payload session in api)', () => {
  let app: INestApplication<App>;
  let redis: Redis;
  // Fake Payload: which tokens are valid sessions and who owns them.
  const sessions = new Map<string, AuthUser>();
  let meCalls = 0;

  const buyer: AuthUser = {
    id: 900001,
    email: 'b@x',
    name: null,
    role: 'buyer',
  };
  const seller: AuthUser = {
    id: 900002,
    email: 's@x',
    name: 'S',
    role: 'seller',
  };

  async function login(user: AuthUser) {
    const sid = randomUUID();
    const token = await payloadToken({ id: user.id, sid });
    sessions.set(token, user);
    return { token, sid };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [SellerOnlyController],
    })
      .overrideProvider(PayloadUsersClient)
      .useValue({
        me: (token: string) => {
          meCalls++;
          return Promise.resolve(sessions.get(token) ?? null);
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
    redis = app.get(REDIS);
  });

  afterAll(async () => {
    for (const u of [buyer, seller]) {
      const sids = await redis.smembers(userSessionsKey(u.id));
      await redis.del(userSessionsKey(u.id), ...sids.map(sessionKey));
    }
    await app.close();
  });

  beforeEach(() => {
    meCalls = 0;
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('401 without a token', async () => {
    await get('/v1/auth/me').expect(401);
  });

  it('401 for a token signed with another secret, without asking Payload', async () => {
    const forged = await payloadToken(
      { id: buyer.id, sid: randomUUID() },
      { key: new TextEncoder().encode('x'.repeat(32)) },
    );
    await get('/v1/auth/me').set('Authorization', `JWT ${forged}`).expect(401);
    expect(meCalls).toBe(0);
  });

  it('401 for an expired token', async () => {
    const expired = await payloadToken(
      { id: buyer.id, sid: randomUUID() },
      { expiresIn: '-1m' },
    );
    await get('/v1/auth/me').set('Authorization', `JWT ${expired}`).expect(401);
    expect(meCalls).toBe(0);
  });

  it('accepts the Payload cookie and caches the session in Redis', async () => {
    const { token, sid } = await login(buyer);
    const res = await get('/v1/auth/me')
      .set('Cookie', `other=1; payload-token=${token}`)
      .expect(200);
    expect(res.body).toEqual(buyer);
    expect(meCalls).toBe(1);

    expect(JSON.parse((await redis.get(sessionKey(sid)))!)).toEqual(buyer);
    expect(await redis.sismember(userSessionsKey(buyer.id), sid)).toBe(1);
    const ttl = await redis.ttl(sessionKey(sid));
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(300);

    // Second request is served from Redis.
    await get('/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(meCalls).toBe(1);
  });

  it('401 once Payload no longer knows the session (logged out) and cache is cleared', async () => {
    const { token, sid } = await login(buyer);
    await get('/v1/auth/me').set('Authorization', `JWT ${token}`).expect(200);

    // What web does on logout: drop the session from Payload + invalidate the cache.
    sessions.delete(token);
    const sids = await redis.smembers(userSessionsKey(buyer.id));
    await redis.del(userSessionsKey(buyer.id), ...sids.map(sessionKey));
    expect(sids).toContain(sid);

    await get('/v1/auth/me').set('Authorization', `JWT ${token}`).expect(401);
  });

  it('enforces roles: 403 for a buyer, 200 for a seller', async () => {
    const b = await login(buyer);
    const s = await login(seller);
    await get('/v1/test-only/seller')
      .set('Authorization', `JWT ${b.token}`)
      .expect(403);
    const res = await get('/v1/test-only/seller')
      .set('Authorization', `JWT ${s.token}`)
      .expect(200);
    expect(res.body).toEqual({ ok: true, id: seller.id });
  });

  it('rejects a cached session that belongs to another user id', async () => {
    const { token, sid } = await login(buyer);
    await redis.set(sessionKey(sid), JSON.stringify(seller), 'EX', 60);
    // Cache says "seller" but the token is the buyer's: ignore cache, ask Payload.
    const res = await get('/v1/auth/me')
      .set('Authorization', `JWT ${token}`)
      .expect(200);
    expect(res.body).toEqual(buyer);
    expect(meCalls).toBe(1);
  });
});

describe('auth when Redis is down', () => {
  it('still authenticates via Payload', async () => {
    const user: AuthUser = {
      id: 900003,
      email: 'r@x',
      name: null,
      role: 'buyer',
    };
    const token = await payloadToken({ id: user.id, sid: randomUUID() });
    const deadRedis = new Redis({
      port: 1,
      lazyConnect: true,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(REDIS)
      .useValue(deadRedis)
      .overrideProvider(PayloadUsersClient)
      .useValue({ me: () => Promise.resolve(user) })
      .compile();
    const app = moduleRef.createNestApplication<INestApplication<App>>();
    app.setGlobalPrefix('v1');
    await app.init();
    try {
      const res = await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', `JWT ${token}`)
        .expect(200);
      expect(res.body).toEqual(user);
    } finally {
      await app.close();
    }
  });
});
