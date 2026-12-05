import { Global, Module } from '@nestjs/common';

import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { OptionalAuthGuard } from './optional-auth.guard.js';
import { PayloadTokenService } from './payload-token.service.js';
import { PayloadUsersClient } from './payload-users.client.js';
import { SessionService } from './session.service.js';

/**
 * Login/logout happen in apps/web (Payload). api trusts the same session:
 * verifies Payload's JWT, caches the session in Redis, checks roles.
 * Use @Auth() / @Auth('seller') and @CurrentUser() in controllers.
 */
@Global()
@Module({
  controllers: [AuthController],
  providers: [
    OptionalAuthGuard,
    PayloadTokenService,
    PayloadUsersClient,
    SessionService,
    AuthGuard,
  ],
  exports: [SessionService, AuthGuard, OptionalAuthGuard],
})
export class AuthModule {}
