import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

import type { Env } from '../config/env.js';
import { REDIS } from '../redis/redis.constants.js';
import type { AuthUser } from './auth.types.js';
import { PayloadTokenService } from './payload-token.service.js';
import { PayloadUsersClient } from './payload-users.client.js';
import { sessionKey, userSessionsKey } from '@marketplace/contracts';

/**
 * Resolves a Payload token to a user:
 *   1. verify signature/expiry locally (bad tokens never reach Redis or web)
 *   2. Redis session cache
 *   3. fall back to Payload /api/users/me, then cache the result
 * Redis failures degrade to step 3 instead of failing the request.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly ttl: number;

  constructor(
    private readonly tokens: PayloadTokenService,
    private readonly users: PayloadUsersClient,
    @Inject(REDIS) private readonly redis: Redis,
    config: ConfigService<Env, true>,
  ) {
    this.ttl = config.get('SESSION_CACHE_TTL_SECONDS', { infer: true });
  }

  async resolve(token: string): Promise<AuthUser | null> {
    const claims = await this.tokens.verify(token);
    if (!claims) return null;

    const cached = await this.readCache(claims.sid);
    if (cached && cached.id === claims.userId) return cached;

    const user = await this.users.me(token);
    if (!user || user.id !== claims.userId) return null;

    const ttl = Math.min(this.ttl, claims.exp - Math.floor(Date.now() / 1000));
    if (ttl > 0) await this.writeCache(claims.sid, user, ttl);
    return user;
  }

  private async readCache(sid: string): Promise<AuthUser | null> {
    try {
      const raw = await this.redis.get(sessionKey(sid));
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch (err) {
      this.logger.warn(`session cache read failed: ${(err as Error).message}`);
      return null;
    }
  }

  private async writeCache(sid: string, user: AuthUser, ttl: number) {
    try {
      const setKey = userSessionsKey(user.id);
      await this.redis
        .multi()
        .set(sessionKey(sid), JSON.stringify(user), 'EX', ttl)
        .sadd(setKey, sid)
        // The index only needs to outlive the longest cached session.
        .expire(setKey, this.ttl)
        .exec();
    } catch (err) {
      this.logger.warn(`session cache write failed: ${(err as Error).message}`);
    }
  }
}
