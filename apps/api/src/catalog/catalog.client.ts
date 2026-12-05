import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../config/env.js';

/** What api needs to know about a product (read from Payload, public data only). */
export interface ProductInfo {
  id: number;
  title: string;
  slug: string;
  /** kopecks */
  price: number;
  stock: number;
  sellerId: number;
  imageUrl: string | null;
}

type PayloadMedia = {
  url?: string | null;
  sizes?: { card?: { url?: string | null } };
};
type PayloadProduct = {
  id: number;
  title: string;
  slug: string;
  price: number;
  stock: number;
  seller: number | { id: number };
  images?: (number | PayloadMedia)[] | null;
};

/**
 * Reads products through Payload's public REST API, i.e. with guest access:
 * only active products are returned, so a missing id means "not for sale".
 */
@Injectable()
export class CatalogClient {
  private readonly baseUrl: string;

  constructor(config: ConfigService<Env, true>) {
    this.baseUrl = config.get('WEB_INTERNAL_URL', { infer: true });
  }

  async getProducts(ids: number[]): Promise<Map<number, ProductInfo>> {
    const result = new Map<number, ProductInfo>();
    if (ids.length === 0) return result;
    const url = new URL('/api/products', this.baseUrl);
    url.searchParams.set('where[id][in]', [...new Set(ids)].join(','));
    url.searchParams.set('limit', String(ids.length));
    url.searchParams.set('depth', '1');
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok)
      throw new Error(`Payload /api/products responded ${res.status}`);
    const body = (await res.json()) as { docs: PayloadProduct[] };
    for (const p of body.docs) {
      const image = p.images?.find(
        (m): m is PayloadMedia => typeof m === 'object',
      );
      result.set(p.id, {
        id: p.id,
        title: p.title,
        slug: p.slug,
        price: Number(p.price),
        stock: Number(p.stock),
        sellerId: typeof p.seller === 'object' ? p.seller.id : p.seller,
        imageUrl: image?.sizes?.card?.url || image?.url || null,
      });
    }
    return result;
  }
}
