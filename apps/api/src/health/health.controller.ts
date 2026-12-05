import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Redis } from 'ioredis';

import { DRIZZLE } from '../database/database.constants.js';
import type { Database } from '../database/database.module.js';
import { REDIS } from '../redis/redis.constants.js';

type Check = 'up' | 'down';

const withTimeout = <T>(p: Promise<T>, ms = 2000) =>
  Promise.race([
    p,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), ms),
    ),
  ]);

@Controller('health')
export class HealthController {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** 200 when Postgres and Redis respond, 503 otherwise. */
  @Get()
  async check() {
    const [database, redis] = await Promise.all([
      this.probe(() => this.db.execute(sql`select 1`)),
      this.probe(() => this.redis.ping()),
    ]);
    const body = {
      status: database === 'up' && redis === 'up' ? 'ok' : 'error',
      checks: { database, redis },
    };
    if (body.status !== 'ok') throw new ServiceUnavailableException(body);
    return body;
  }

  private async probe(fn: () => Promise<unknown>): Promise<Check> {
    try {
      await withTimeout(fn());
      return 'up';
    } catch {
      return 'down';
    }
  }
}
