import { Module } from '@nestjs/common';
import { ShopifyModule } from '../shopify/shopify.module.js';
import { StoresModule } from '../stores/stores.module.js';
import { ImportController } from './import.controller.js';
import { ImportService } from './import.service.js';

@Module({
  imports: [ShopifyModule, StoresModule],
  controllers: [ImportController],
  providers: [ImportService],
})
export class ImportModule {}
