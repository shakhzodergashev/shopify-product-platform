import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

// One shared database client for the whole app.
// Other services get it through dependency injection: constructor(private prisma: PrismaService)
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    // Prisma 7 talks to PostgreSQL through a driver adapter.
    const adapter = new PrismaPg({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
    });
    super({ adapter });
  }

  // Connect when the app starts, so a wrong DATABASE_URL fails early and clearly.
  async onModuleInit() {
    await this.$connect();
  }

  // Close the connections when the app stops.
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
