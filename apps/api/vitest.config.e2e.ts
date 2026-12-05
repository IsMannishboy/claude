import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Tests sign their own Payload-style tokens with this secret.
    env: { PAYLOAD_SECRET: 'e2e-test-secret' },
    // Suites share one Redis; keep them sequential.
    fileParallelism: false,
  },
});
