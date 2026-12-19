import { Module } from '@nestjs/common';
import { ShopifyModule } from '../shopify/shopify.module.js';
import { StoresController } from './stores.controller.js';
import { StoresService } from './stores.service.js';

@Module({
  imports: [ShopifyModule],
  controllers: [StoresController],
  providers: [StoresService],
  exports: [StoresService], // the import module will use findOne()
})
export class StoresModule {}
