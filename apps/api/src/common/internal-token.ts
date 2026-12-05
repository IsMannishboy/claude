import { createHash } from 'node:crypto';

/**
 * Service-to-service token for apps/web internal endpoints, derived from the
 * shared PAYLOAD_SECRET. Must match apps/web src/lib/internalAuth.ts.
 */
export const internalToken = (secret: string) =>
  createHash('sha256').update(`${secret}:internal-api`).digest('hex');
