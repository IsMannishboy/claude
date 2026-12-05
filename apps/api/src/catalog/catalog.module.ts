import { Global, Module } from '@nestjs/common';

import { CatalogClient } from './catalog.client.js';
import { StockClient } from './stock.client.js';

/** Clients for product data and stock, both owned by Payload (apps/web). */
@Global()
@Module({
  providers: [CatalogClient, StockClient],
  exports: [CatalogClient, StockClient],
})
export class CatalogModule {}
