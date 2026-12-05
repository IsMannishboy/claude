import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema/index.ts',
  out: './drizzle',
  // Only manage our own schema; never diff/drop Payload's tables.
  schemaFilter: ['app'],
  migrations: {
    schema: 'app',
    table: '__drizzle_migrations',
  },
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
});
