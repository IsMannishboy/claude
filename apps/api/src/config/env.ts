import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  // Same value as apps/web: used to verify Payload's JWTs locally.
  PAYLOAD_SECRET: z.string().min(1),
  // apps/web inside the internal network; asked for the user when the cache is empty.
  WEB_INTERNAL_URL: z.url().default('http://localhost:3000'),
  // How long a verified session is cached in Redis (capped by the token expiry).
  SESSION_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  // Set to true when the site is served over HTTPS (guest cart cookie gets `Secure`).
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule: fail fast on startup with a readable message. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  return result.data;
}
