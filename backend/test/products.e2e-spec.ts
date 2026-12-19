import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// Products and price-history API against the real database, with known test data.
describe('Products API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const domains = ['products-test-a.example', 'products-test-b.example'];
  let storeA: number;
  let storeB: number;
  let runnerId: number;

  const get = (url: string) => request(app.getHttpServer()).get(url);
  // Only look at OUR test stores, so other data in the dev database doesn't matter.
  const mine = () => `storeIds=${storeA},${storeB}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.store.deleteMany({ where: { domain: { in: domains } } });
    storeA = (
      await prisma.store.create({
        data: { domain: domains[0], name: 'Store A' },
      })
    ).id;
    storeB = (
      await prisma.store.create({
        data: { domain: domains[1], name: 'Store B' },
      })
    ).id;

    // 4 products: [store, title, minPrice, available, price changed recently?]
    const rows: [number, string, string, boolean, boolean][] = [
      [storeA, "Men's Tree Runner", '98.00', true, true],
      [storeA, 'Wool Lounger', '120.00', false, false],
      [storeB, 'Lip Gloss', '9.50', true, false],
      [storeB, 'Trail runner jacket', '150.00', true, false],
    ];
    for (const [
      i,
      [storeId, title, minPrice, available, changed],
    ] of rows.entries()) {
      const p = await prisma.product.create({
        data: {
          storeId,
          shopifyId: `test-${i}`,
          title,
          handle: `h-${i}`,
          minPrice,
          available,
          lastPriceChangeAt: changed ? new Date() : null,
          images: {
            create: [{ src: `https://cdn.example/${i}.png`, position: 1 }],
          },
          variants: {
            create: [
              {
                storeId,
                shopifyId: `test-v${i}`,
                title: 'Size 9',
                price: minPrice,
                available,
                options: { Size: '9' },
              },
            ],
          },
        },
        include: { variants: true },
      });
      if (i === 0) {
        runnerId = p.id;
        // Starting record (110.00), then one real change: 110.00 -> 98.00
        await prisma.priceHistory.createMany({
          data: [
            {
              variantId: p.variants[0].id,
              oldPrice: null,
              newPrice: '110.00',
              changedAt: new Date('2026-12-17'),
            },
            {
              variantId: p.variants[0].id,
              oldPrice: '110.00',
              newPrice: '98.00',
              changedAt: new Date('2026-12-18'),
            },
          ],
        });
      }
    }
  });

  afterAll(async () => {
    await prisma.store.deleteMany({ where: { domain: { in: domains } } });
    await app.close();
  });

  const titles = (res: request.Response) =>
    (res.body as { data: { title: string }[] }).data.map((p) => p.title);

  it('lists products with the total count', async () => {
    const res = await get(`/products?${mine()}`).expect(200);
    expect(res.body.meta).toEqual({
      page: 1,
      limit: 24,
      total: 4,
      totalPages: 1,
    });
    expect(res.body.data[0]).toMatchObject({
      title: 'Lip Gloss', // default sort: title A-Z
      price: '9.50', // money as an exact string
      image: 'https://cdn.example/2.png',
      store: { name: 'Store B' },
    });
  });

  it('search is case-insensitive', async () => {
    const res = await get(`/products?${mine()}&search=RUNNER`).expect(200);
    expect(titles(res)).toEqual(["Men's Tree Runner", 'Trail runner jacket']);
  });

  it('filters by store, price range and availability together', async () => {
    expect(titles(await get(`/products?storeIds=${storeA}`))).toEqual([
      "Men's Tree Runner",
      'Wool Lounger',
    ]);
    expect(
      titles(await get(`/products?${mine()}&minPrice=50&maxPrice=130`)),
    ).toEqual(["Men's Tree Runner", 'Wool Lounger']);
    expect(titles(await get(`/products?${mine()}&available=false`))).toEqual([
      'Wool Lounger',
    ]);
    expect(
      titles(
        await get(
          `/products?${mine()}&search=runner&available=true&maxPrice=100`,
        ),
      ),
    ).toEqual(["Men's Tree Runner"]);
  });

  it('sorts by price and title', async () => {
    expect(titles(await get(`/products?${mine()}&sort=price_asc`))).toEqual([
      'Lip Gloss',
      "Men's Tree Runner",
      'Wool Lounger',
      'Trail runner jacket',
    ]);
    expect(titles(await get(`/products?${mine()}&sort=price_desc`))[0]).toBe(
      'Trail runner jacket',
    );
    expect(titles(await get(`/products?${mine()}&sort=title_desc`))[0]).toBe(
      'Wool Lounger',
    );
  });

  it('paginates on the server', async () => {
    const page2 = await get(
      `/products?${mine()}&sort=price_asc&limit=3&page=2`,
    ).expect(200);
    expect(titles(page2)).toEqual(['Trail runner jacket']);
    expect(page2.body.meta).toEqual({
      page: 2,
      limit: 3,
      total: 4,
      totalPages: 2,
    });
  });

  it('marks recent price changes for the catalog badge', async () => {
    const res = await get(`/products?${mine()}&search=tree`).expect(200);
    expect(res.body.data[0].recentPriceChange).toBe(true);
    const other = await get(`/products?${mine()}&search=lounger`).expect(200);
    expect(other.body.data[0].recentPriceChange).toBe(false);
  });

  it('rejects bad query values with our error format', async () => {
    const bad = await get(
      '/products?sort=cheapest&page=0&available=maybe',
    ).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    const range = await get('/products?minPrice=100&maxPrice=10').expect(400);
    expect(range.body.error.code).toBe('INVALID_PRICE_RANGE');
  });

  it('GET /products/:id returns images and variants', async () => {
    const res = await get(`/products/${runnerId}`).expect(200);
    expect(res.body).toMatchObject({
      title: "Men's Tree Runner",
      store: { name: 'Store A' },
      images: [{ src: 'https://cdn.example/0.png', position: 1 }],
      variants: [{ title: 'Size 9', price: '98.00', options: { Size: '9' } }],
    });
    const missing = await get('/products/999999999').expect(404);
    expect(missing.body.error.code).toBe('PRODUCT_NOT_FOUND');
  });

  it('GET /products/:id/price-history returns the history oldest first', async () => {
    const res = await get(`/products/${runnerId}/price-history`).expect(200);
    expect(res.body.variants[0]).toMatchObject({
      title: 'Size 9',
      currentPrice: '98.00',
      history: [
        { oldPrice: null, newPrice: '110.00' },
        { oldPrice: '110.00', newPrice: '98.00' },
      ],
    });
    await get('/products/999999999/price-history').expect(404);
  });
});
