import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jwtVerify } from 'jose';
import { createHash } from 'node:crypto';

import type { Env } from '../config/env.js';
import type { VerifiedToken } from './auth.types.js';

/**
 * Verifies Payload JWTs without a network call.
 * Payload signs with HS256 using sha256(PAYLOAD_SECRET) as hex, first 32 chars
 * (payload/dist/index.js). If Payload ever changes this, tokens simply fail
 * verification here (401) rather than being accepted.
 */
@Injectable()
export class PayloadTokenService {
  private readonly key: Uint8Array;

  constructor(config: ConfigService<Env, true>) {
    const derived = createHash('sha256')
      .update(config.get('PAYLOAD_SECRET', { infer: true }))
      .digest('hex')
      .slice(0, 32);
    this.key = new TextEncoder().encode(derived);
  }

  async verify(token: string): Promise<VerifiedToken | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
      });
      const { id, sid, exp, collection } = payload as Record<string, unknown>;
      if (
        collection !== 'users' ||
        typeof id !== 'number' ||
        typeof sid !== 'string' ||
        typeof exp !== 'number'
      ) {
        return null;
      }
      return { userId: id, sid, exp };
    } catch {
      return null;
    }
  }
}
