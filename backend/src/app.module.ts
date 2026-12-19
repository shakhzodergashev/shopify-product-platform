import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StoresModule } from './stores/stores.module.js';

@Module({
  imports: [
    // Reads backend/.env; isGlobal lets any module inject ConfigService.
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    StoresModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
