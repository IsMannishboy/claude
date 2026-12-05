import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  INTERNAL_TOKEN_HEADER,
  internalToken,
} from '@marketplace/contracts/server';
import type { Env } from '../config/env.js';

export interface StockLine {
  productId: number;
  quantity: number;
}

export interface ReservedLine extends StockLine {
  title: string;
  slug: string;
  /** kopecks, frozen at reservation */
  price: number;
  sellerId: number;
}

/** Thrown when Payload refuses a reservation; carries the offending product. */
export class OutOfStockError extends ConflictException {
  constructor(readonly productId: number) {
    super({ error: 'out_of_stock', productId });
  }
}

/**
 * Atomic stock operations, executed by Payload (owner of the products table)
 * via internal endpoints in apps/web src/endpoints/stock.ts.
 */
@Injectable()
export class StockClient {
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(config: ConfigService<Env, true>) {
    this.baseUrl = config.get('WEB_INTERNAL_URL', { infer: true });
    this.token = internalToken(config.get('PAYLOAD_SECRET', { infer: true }));
  }

  async reserve(items: StockLine[]): Promise<ReservedLine[]> {
    const res = await this.post('/api/products/stock/reserve', items);
    if (res.status === 409) {
      const body = (await res.json()) as { productId: number };
      throw new OutOfStockError(body.productId);
    }
    if (!res.ok) throw new Error(`stock reserve failed: ${res.status}`);
    return ((await res.json()) as { items: ReservedLine[] }).items;
  }

  async release(items: StockLine[]): Promise<void> {
    if (items.length === 0) return;
    const res = await this.post('/api/products/stock/release', items);
    if (!res.ok) throw new Error(`stock release failed: ${res.status}`);
  }

  private post(path: string, items: StockLine[]) {
    return fetch(new URL(path, this.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [INTERNAL_TOKEN_HEADER]: this.token,
      },
      body: JSON.stringify({ items }),
      signal: AbortSignal.timeout(5000),
    });
  }
}
