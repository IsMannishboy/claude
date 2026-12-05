import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';

import type { Env } from '../config/env.js';
import * as schema from './schema/index.js';
import { DRIZZLE, PG_POOL } from './database.constants.js';

export type Database = NodePgDatabase<typeof schema>;

// Resolved from the package root both in dev (src/) and in the build (dist/).
const MIGRATIONS_DIR = join(import.meta.dirname, '..', '..', 'drizzle');

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new Pool({
          connectionString: config.get('DATABASE_URL', { infer: true }),
          max: 10,
        }),
    },
    {
      provide: DRIZZLE,
      inject: [PG_POOL],
      useFactory: (pool: Pool): Database => drizzle(pool, { schema }),
    },
  ],
  exports: [DRIZZLE, PG_POOL],
})
export class DatabaseModule
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {}

  /** Apply pending migrations from ./drizzle on every start (idempotent). */
  async onApplicationBootstrap() {
    if (!existsSync(join(MIGRATIONS_DIR, 'meta', '_journal.json'))) {
      this.logger.warn(`No migrations found in ${MIGRATIONS_DIR}, skipping`);
      return;
    }
    await migrate(this.db, {
      migrationsFolder: MIGRATIONS_DIR,
      migrationsSchema: 'app',
      migrationsTable: '__drizzle_migrations',
    });
    this.logger.log('Database migrations are up to date');
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}
