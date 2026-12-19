import { Module } from '@nestjs/common';
import { ShopifyClient } from './shopify.client.js';

@Module({
  providers: [ShopifyClient],
  exports: [ShopifyClient], // used by the stores and import modules
})
export class ShopifyModule {}
