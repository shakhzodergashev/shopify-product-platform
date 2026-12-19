import { Injectable } from '@nestjs/common';
import { ImportStatus, StoreStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary() {
    // These queries don't depend on each other, so run them all at the same time.
    const [
      storesCount,
      productsCount,
      variantsCount,
      productsWithPriceChanges,
      priceChangesCount,
      lastSuccessfulImport,
      recentPriceChanges,
      failedStores,
    ] = await Promise.all([
      this.prisma.store.count(),
      this.prisma.product.count(),
      this.prisma.variant.count(),
      // Products with at least one REAL change (starting records don't count).
      this.prisma.product.count({
        where: { lastPriceChangeAt: { not: null } },
      }),
      this.prisma.priceHistory.count({ where: { oldPrice: { not: null } } }),
      this.prisma.importRun.findFirst({
        where: { status: ImportStatus.SUCCESS },
        orderBy: { finishedAt: 'desc' },
        select: {
          finishedAt: true,
          store: { select: { id: true, name: true } },
        },
      }),
      // Optional: the 10 most recent real price changes.
      this.prisma.priceHistory.findMany({
        where: { oldPrice: { not: null } },
        orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
        take: 10,
        select: {
          oldPrice: true,
          newPrice: true,
          changedAt: true,
          variant: {
            select: {
              title: true,
              product: {
                select: {
                  id: true,
                  title: true,
                  store: { select: { name: true, currency: true } },
                },
              },
            },
          },
        },
      }),
      // Optional: stores whose last import failed.
      this.prisma.store.findMany({
        where: { status: StoreStatus.FAILED },
        orderBy: { lastImportAt: 'desc' },
        select: {
          id: true,
          domain: true,
          name: true,
          lastError: true,
          lastImportAt: true,
        },
      }),
    ]);

    return {
      storesCount,
      productsCount,
      variantsCount,
      productsWithPriceChanges,
      priceChangesCount,
      lastSuccessfulImportAt: lastSuccessfulImport?.finishedAt ?? null,
      lastSuccessfulImportStore: lastSuccessfulImport?.store ?? null,
      recentPriceChanges: recentPriceChanges.map((c) => ({
        productId: c.variant.product.id,
        productTitle: c.variant.product.title,
        variantTitle: c.variant.title,
        storeName: c.variant.product.store.name,
        currency: c.variant.product.store.currency,
        oldPrice: c.oldPrice?.toFixed(2) ?? null,
        newPrice: c.newPrice.toFixed(2),
        changedAt: c.changedAt,
      })),
      failedStores,
    };
  }
}
