import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// The dev database may hold other data, so we compare numbers BEFORE and AFTER
// adding known test data, instead of expecting exact totals.
describe('Dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const domains = [
    'dashboard-test-ok.example',
    'dashboard-test-failed.example',
  ];

  const summary = async () =>
    (await request(app.getHttpServer()).get('/dashboard').expect(200)).body;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.store.deleteMany({ where: { domain: { in: domains } } });
  });

  afterAll(async () => {
    await prisma.store.deleteMany({ where: { domain: { in: domains } } });
    await app.close();
  });

  it('counts stores, products, variants and real price changes', async () => {
    const before = await summary();

    const store = await prisma.store.create({
      data: { domain: domains[0], name: 'Dash OK' },
    });
    await prisma.store.create({
      data: {
        domain: domains[1],
        name: 'Dash Failed',
        status: 'FAILED',
        lastError: 'Blocked (HTTP 403)',
      },
    });
    const product = await prisma.product.create({
      data: {
        storeId: store.id,
        shopifyId: 'dash-1',
        title: 'Dashboard Shoe',
        handle: 'dash-shoe',
        minPrice: '80.00',
        lastPriceChangeAt: new Date(),
        variants: {
          create: [
            {
              storeId: store.id,
              shopifyId: 'dash-v1',
              title: 'Size 9',
              price: '80.00',
              options: {},
            },
          ],
        },
      },
      include: { variants: true },
    });
    await prisma.priceHistory.createMany({
      data: [
        {
          variantId: product.variants[0].id,
          oldPrice: null,
          newPrice: '100.00',
          changedAt: new Date(Date.now() - 1000),
        },
        {
          variantId: product.variants[0].id,
          oldPrice: '100.00',
          newPrice: '80.00',
        },
      ],
    });
    const finishedAt = new Date(Date.now() + 60_000); // newest successful import
    await prisma.importRun.create({
      data: { storeId: store.id, status: 'SUCCESS', finishedAt },
    });

    const after = await summary();

    expect(after.storesCount - before.storesCount).toBe(2);
    expect(after.productsCount - before.productsCount).toBe(1);
    expect(after.variantsCount - before.variantsCount).toBe(1);
    expect(
      after.productsWithPriceChanges - before.productsWithPriceChanges,
    ).toBe(1);
    // The starting record is not a change; only 100 -> 80 counts.
    expect(after.priceChangesCount - before.priceChangesCount).toBe(1);
    expect(after.lastSuccessfulImportAt).toBe(finishedAt.toISOString());

    expect(after.recentPriceChanges[0]).toMatchObject({
      productTitle: 'Dashboard Shoe',
      variantTitle: 'Size 9',
      storeName: 'Dash OK',
      oldPrice: '100.00',
      newPrice: '80.00',
    });
    expect(after.failedStores).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          domain: domains[1],
          lastError: 'Blocked (HTTP 403)',
        }),
      ]),
    );
  });
});
