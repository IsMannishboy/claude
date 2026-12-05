import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import request from 'supertest';
import { App } from 'supertest/types.js';

import type { Pool } from 'pg';

import { AppModule } from '../src/app.module.js';
import { PG_POOL } from '../src/database/database.constants.js';
import { REDIS } from '../src/redis/redis.constants.js';

// Requires the local infrastructure: `pnpm infra:up` from the repo root.

async function createApp(redis?: Redis): Promise<INestApplication<App>> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (redis) builder = builder.overrideProvider(REDIS).useValue(redis);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.setGlobalPrefix('v1');
  await app.init();
  return app;
}

describe('GET /v1/health', () => {
  it('returns 200 when Postgres and Redis are up', async () => {
    const app = await createApp();
    try {
      const res = await request(app.getHttpServer())
        .get('/v1/health')
        .expect(200);
      expect(res.body).toEqual({
        status: 'ok',
        checks: { database: 'up', redis: 'up' },
      });
    } finally {
      await app.close();
    }
  });

  it('returns 503 when Redis is unreachable', async () => {
    // Nothing listens on port 1: every command fails immediately.
    const deadRedis = new Redis({
      port: 1,
      lazyConnect: true,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    const app = await createApp(deadRedis);
    try {
      const res = await request(app.getHttpServer())
        .get('/v1/health')
        .expect(503);
      expect(res.body.checks).toEqual({ database: 'up', redis: 'down' });
    } finally {
      await app.close();
    }
  });

  it('creates the "app" schema through migrations', async () => {
    const app = await createApp();
    try {
      const pool = app.get<Pool>(PG_POOL);
      const { rows } = await pool.query<{ n: string }>(
        `select count(*) as n from app.__drizzle_migrations`,
      );
      expect(Number(rows[0].n)).toBeGreaterThanOrEqual(1);
    } finally {
      await app.close();
    }
  });
});
