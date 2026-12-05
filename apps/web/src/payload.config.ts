import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Categories } from './collections/Categories'
import { Media } from './collections/Media'
import { Products } from './collections/Products'
import { Users } from './collections/Users'
import { migrations } from './migrations/index'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

if (!process.env.PAYLOAD_SECRET) throw new Error('PAYLOAD_SECRET is not set')
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set')

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Users, Categories, Products, Media],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL,
    },
    // All Payload tables live in the "payload" schema; the "app" schema belongs to apps/api.
    schemaName: 'payload',
    // Schema changes go through migrations only (pnpm migrate:create / pnpm migrate),
    // never through dev auto-push, so dev and prod stay identical.
    push: false,
    // Applied automatically on startup when NODE_ENV=production.
    prodMigrations: migrations,
  }),
  sharp,
  plugins: [],
})
