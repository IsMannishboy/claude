import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

import { extractToken, type AuthedRequest } from './auth.guard.js';
import { SessionService } from './session.service.js';

/** Like AuthGuard, but lets guests through (req.user stays undefined). */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token = extractToken(req);
    const user = token ? await this.sessions.resolve(token) : null;
    if (user) req.user = user;
    return true;
  }
}
