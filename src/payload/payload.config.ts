import path from 'path';
import { buildConfig } from 'payload/config';
import { webpackBundler } from '@payloadcms/bundler-webpack';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { slateEditor } from '@payloadcms/richtext-slate';
import { Users } from './collections/Users';
import { Categories } from './collections/Categories';
import { Products } from './collections/Products';
import { Media } from './collections/Media';

export default buildConfig({
  serverURL: process.env.PUBLIC_URL,
  admin: { user: Users.slug, bundler: webpackBundler() },
  editor: slateEditor({}),
  collections: [Users, Categories, Products, Media],
  db: postgresAdapter({ pool: { connectionString: process.env.DATABASE_URI } }),
  typescript: { outputFile: path.resolve(__dirname, 'payload-types.ts') },
});
