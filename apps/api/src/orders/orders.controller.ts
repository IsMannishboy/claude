import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';

import { Auth, CurrentUser } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ZodBody } from '../common/zod-body.pipe.js';
import { orderStatus } from '../database/schema/index.js';
import { OrdersService } from './orders.service.js';

const checkoutSchema = z.object({
  contactName: z.string().trim().min(1, 'Укажите имя').max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{5,25}$/, 'Неверный формат телефона'),
  address: z.string().trim().min(5, 'Укажите адрес доставки').max(500),
  comment: z.string().trim().max(1000).optional().nullable(),
});

const statusSchema = z.object({ status: z.enum(orderStatus.enumValues) });

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Checkout the current user's cart. Guests must log in first (401). */
  @Post()
  @Auth()
  checkout(
    @CurrentUser() user: AuthUser | null,
    @Body(new ZodBody(checkoutSchema)) body: z.infer<typeof checkoutSchema>,
  ) {
    return this.orders.checkout(user!, body);
  }

  /** My purchases. */
  @Get()
  @Auth()
  mine(@CurrentUser() user: AuthUser | null) {
    return this.orders.listForBuyer(user!.id);
  }

  @Get(':id')
  @Auth()
  one(
    @CurrentUser() user: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.orders.getVisible(id, user!);
  }

  /** Buyer: cancel own "new" order. */
  @Post(':id/cancel')
  @Auth()
  cancel(
    @CurrentUser() user: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.orders.changeStatus(id, user!, 'cancelled');
  }

  /** Seller (own orders) / admin: move the order along. */
  @Patch(':id/status')
  @Auth('seller', 'admin')
  setStatus(
    @CurrentUser() user: AuthUser | null,
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodBody(statusSchema)) body: z.infer<typeof statusSchema>,
  ) {
    return this.orders.changeStatus(id, user!, body.status);
  }
}

@Controller('seller/orders')
export class SellerOrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Seller: orders for my products. Admin: all orders. */
  @Get()
  @Auth('seller', 'admin')
  list(@CurrentUser() user: AuthUser | null, @Query('status') status?: string) {
    const parsed = z
      .enum(orderStatus.enumValues)
      .optional()
      .safeParse(status || undefined);
    return this.orders.listForSeller(
      user!,
      parsed.success ? parsed.data : undefined,
    );
  }
}
