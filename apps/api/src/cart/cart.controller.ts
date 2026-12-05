import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { z } from 'zod';

import { CurrentUser, MaybeAuth } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ZodBody } from '../common/zod-body.pipe.js';
import type { Env } from '../config/env.js';
import {
  CartService,
  MAX_QUANTITY_PER_LINE,
  type CartView,
} from './cart.service.js';

export const CART_COOKIE = 'cart_id';

const qty = z.number().int().min(0).max(MAX_QUANTITY_PER_LINE);
const addSchema = z.object({
  productId: z.number().int().positive(),
  quantity: qty.min(1).default(1),
});
const setSchema = z.object({ quantity: qty });

function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim()) || null;
    }
  }
  return null;
}

/**
 * Cart for guests and users. Guests are identified by the `cart_id` cookie;
 * after login the guest cart is merged into the user's cart automatically.
 */
@Controller('cart')
@MaybeAuth()
export class CartController {
  private readonly secureCookie: boolean;

  constructor(
    private readonly cart: CartService,
    config: ConfigService<Env, true>,
  ) {
    this.secureCookie = config.get('COOKIE_SECURE', { infer: true });
  }

  @Get()
  async get(
    @CurrentUser() user: AuthUser | null,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CartView> {
    const cartId = await this.resolve(user, req, res, false);
    return this.cart.view(cartId);
  }

  @Post('items')
  async add(
    @CurrentUser() user: AuthUser | null,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodBody(addSchema)) body: z.infer<typeof addSchema>,
  ): Promise<CartView> {
    const cartId = (await this.resolve(user, req, res, true))!;
    await this.cart.add(cartId, body.productId, body.quantity);
    return this.cart.view(cartId);
  }

  @Put('items/:productId')
  async set(
    @CurrentUser() user: AuthUser | null,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('productId', ParseIntPipe) productId: number,
    @Body(new ZodBody(setSchema)) body: z.infer<typeof setSchema>,
  ): Promise<CartView> {
    const cartId = (await this.resolve(user, req, res, true))!;
    await this.cart.set(cartId, productId, body.quantity);
    return this.cart.view(cartId);
  }

  @Delete('items/:productId')
  async remove(
    @CurrentUser() user: AuthUser | null,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('productId', ParseIntPipe) productId: number,
  ): Promise<CartView> {
    const cartId = await this.resolve(user, req, res, false);
    if (cartId) await this.cart.remove(cartId, productId);
    return this.cart.view(cartId);
  }

  @Delete()
  @HttpCode(200)
  async clear(
    @CurrentUser() user: AuthUser | null,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CartView> {
    const cartId = await this.resolve(user, req, res, false);
    if (cartId) await this.cart.clear(cartId);
    return this.cart.view(cartId);
  }

  private async resolve(
    user: AuthUser | null,
    req: Request,
    res: Response,
    create: boolean,
  ): Promise<string | null> {
    const resolved = await this.cart.resolve(
      { userId: user?.id ?? null, guestCartId: readCookie(req, CART_COOKIE) },
      create,
    );
    const cookie = {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: this.secureCookie,
      path: '/',
    };
    if (resolved.newGuestCartId) {
      res.cookie(CART_COOKIE, resolved.newGuestCartId, {
        ...cookie,
        maxAge: 30 * 86_400_000,
      });
    }
    if (resolved.clearGuestCookie) res.clearCookie(CART_COOKIE, cookie);
    return resolved.cartId;
  }
}
