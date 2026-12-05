import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

import type { Env } from '../config/env.js';
import { REDIS } from './redis.constants.js';

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const redis = new Redis(config.get('REDIS_URL', { infer: true }), {
          // Fail requests fast instead of queueing them forever while Redis is down.
          maxRetriesPerRequest: 2,
        });
        // Log connectivity changes once instead of an unhandled error per retry.
        const logger = new Logger('Redis');
        let down = false;
        redis.on('error', (err: Error) => {
          if (!down) logger.warn(`connection lost: ${err.message}`);
          down = true;
        });
        redis.on('ready', () => {
          if (down) logger.log('connection restored');
          down = false;
        });
        return redis;
      },
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown() {
    // quit() waits for pending replies; if the connection is already gone, just drop it.
    await this.redis.quit().catch(() => this.redis.disconnect());
  }
}
