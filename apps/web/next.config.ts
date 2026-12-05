import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

// apps/api is not exposed publicly: the storefront proxies /v1/* to it, so the
// browser talks to a single origin and session cookies work without CORS.
const apiInternalUrl = process.env.API_INTERNAL_URL || 'http://localhost:4000'

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (apps/web/Dockerfile).
  output: 'standalone',
  // Monorepo root, so dependencies hoisted by pnpm are traced into the bundle.
  outputFileTracingRoot: path.resolve(dirname, '../..'),
  async rewrites() {
    return [{ source: '/v1/:path*', destination: `${apiInternalUrl}/v1/:path*` }]
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    // Monorepo root: pnpm keeps packages in the root node_modules/.pnpm store.
    root: path.resolve(dirname, '../..'),
  },
  // Don't generate AGENTS.md; agent rules live in the root CLAUDE.md.
  agentRules: false,
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
