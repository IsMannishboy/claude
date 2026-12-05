import { SignJWT } from 'jose';
import { createHash, randomUUID } from 'node:crypto';

import type { AuthUser } from '../src/auth/auth.types.js';

const key = () =>
  new TextEncoder().encode(
    createHash('sha256')
      .update(process.env.PAYLOAD_SECRET!)
      .digest('hex')
      .slice(0, 32),
  );

/** A token shaped like Payload's: { id, collection, sid }, HS256. */
export async function payloadToken(
  claims: Record<string, unknown>,
  opts: { key?: Uint8Array; expiresIn?: string } = {},
) {
  return new SignJWT({ collection: 'users', ...claims })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? '2h')
    .sign(opts.key ?? key());
}

/** Fake Payload /api/users/me backed by a map token -> user. */
export function fakeUsers() {
  const sessions = new Map<string, AuthUser>();
  return {
    sessions,
    async login(user: AuthUser) {
      const token = await payloadToken({ id: user.id, sid: randomUUID() });
      sessions.set(token, user);
      return token;
    },
    client: {
      me: (token: string) => Promise.resolve(sessions.get(token) ?? null),
    },
  };
}
