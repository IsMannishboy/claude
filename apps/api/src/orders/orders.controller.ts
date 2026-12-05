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
import {
  checkoutSchema,
  isOrderStatus,
  orderStatusChangeSchema,
} from '@marketplace/contracts';
import type { z } from 'zod';

import { Auth, CurrentUser } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ZodBody } from '../common/zod-body.pipe.js';
import { OrdersService } from './orders.service.js';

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
    @Body(new ZodBody(orderStatusChangeSchema))
    body: z.infer<typeof orderStatusChangeSchema>,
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
    return this.orders.listForSeller(
      user!,
      isOrderStatus(status) ? status : undefined,
    );
  }
}
