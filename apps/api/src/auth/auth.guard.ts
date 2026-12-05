import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import type { AuthUser, Role } from './auth.types.js';
import { ROLES_KEY } from './auth.constants.js';
import { SessionService } from './session.service.js';

/** Payload's auth cookie (cookiePrefix "payload"). */
export const PAYLOAD_COOKIE = 'payload-token';

export type AuthedRequest = Request & { user?: AuthUser };

/** Token from the Payload cookie, or `Authorization: JWT|Bearer <token>`. */
export function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header) {
    const [scheme, value] = header.split(' ');
    if (value && /^(jwt|bearer)$/i.test(scheme)) return value;
  }
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === PAYLOAD_COOKIE) {
      return decodeURIComponent(part.slice(eq + 1).trim()) || null;
    }
  }
  return null;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token = extractToken(req);
    const user = token ? await this.sessions.resolve(token) : null;
    if (!user) throw new UnauthorizedException();

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (roles?.length && !roles.includes(user.role)) {
      throw new ForbiddenException();
    }
    req.user = user;
    return true;
  }
}
