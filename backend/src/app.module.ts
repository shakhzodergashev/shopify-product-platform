import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { PricesModule } from './prices/prices.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProductsModule } from './products/products.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { ImportModule } from './import/import.module.js';
import { StoresModule } from './stores/stores.module.js';

@Module({
  imports: [
    // Reads backend/.env; isGlobal lets any module inject ConfigService.
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    StoresModule,
    ImportModule,
    ProductsModule,
    PricesModule,
    DashboardModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
