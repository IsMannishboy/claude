import { Controller, Get } from '@nestjs/common';

import { Auth, CurrentUser } from './auth.decorators.js';
import type { AuthUser } from './auth.types.js';

@Controller('auth')
export class AuthController {
  /** Who am I, as seen by api. 401 if not logged in via Payload. */
  @Get('me')
  @Auth()
  me(@CurrentUser() user: AuthUser | null): AuthUser {
    // @Auth() guarantees a user here.
    return user!;
  }
}
