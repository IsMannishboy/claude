import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../config/env.js';
import type { AuthUser, Role } from './auth.types.js';

const ROLES: readonly Role[] = ['admin', 'seller', 'buyer'];

/**
 * Asks apps/web (Payload) who owns a token. Payload checks the signature AND that
 * the session still exists (not logged out), so this is the source of truth.
 */
@Injectable()
export class PayloadUsersClient {
  private readonly logger = new Logger(PayloadUsersClient.name);
  private readonly baseUrl: string;

  constructor(config: ConfigService<Env, true>) {
    this.baseUrl = config.get('WEB_INTERNAL_URL', { infer: true });
  }

  async me(token: string): Promise<AuthUser | null> {
    const res = await fetch(new URL('/api/users/me', this.baseUrl), {
      headers: { Authorization: `JWT ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      this.logger.warn(`/api/users/me responded ${res.status}`);
      throw new Error(`Payload /api/users/me responded ${res.status}`);
    }
    const body = (await res.json()) as {
      user?: Record<string, unknown> | null;
    };
    const u = body.user;
    if (!u) return null;
    if (
      typeof u.id !== 'number' ||
      typeof u.email !== 'string' ||
      !ROLES.includes(u.role as Role)
    ) {
      throw new Error('Unexpected user shape from Payload');
    }
    return {
      id: u.id,
      email: u.email,
      name: typeof u.name === 'string' ? u.name : null,
      role: u.role as Role,
    };
  }
}
