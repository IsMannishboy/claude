import {
  applyDecorators,
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';

import { ROLES_KEY } from './auth.constants.js';
import { AuthGuard } from './auth.guard.js';
import type { AuthUser, Role } from './auth.types.js';
import { OptionalAuthGuard } from './optional-auth.guard.js';

/**
 * Require a logged-in user; optionally restrict to roles.
 *   @Auth()                  any logged-in user (401 otherwise)
 *   @Auth('admin', 'seller') only these roles (403 otherwise)
 */
export const Auth = (...roles: Role[]) =>
  applyDecorators(SetMetadata(ROLES_KEY, roles), UseGuards(AuthGuard));

/** Guests allowed; @CurrentUser() is null for them. */
export const MaybeAuth = () => UseGuards(OptionalAuthGuard);

/** The user resolved by AuthGuard / OptionalAuthGuard (null for guests). */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser | null =>
    ctx.switchToHttp().getRequest<{ user?: AuthUser }>().user ?? null,
);
