import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ImportStatus, StoreStatus } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { ImportService } from '../src/import/import.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ShopifyClient } from '../src/shopify/shopify.client.js';
import { ShopifyError } from '../src/shopify/shopify.errors.js';
import type { ShopifyProduct } from '../src/shopify/shopify.types.js';

// Integration test: REAL import code + REAL database, FAKE Shopify (no internet).
// It proves: all pages are imported, re-imports create no duplicates,
// price history is written only on real changes, and failures are recorded.

const product = (id: number, prices: [number, string][]): ShopifyProduct => ({
  id,
  title: `Product ${id}`,
  handle: `product-${id}`,
  vendor: 'Test',
  options: [{ name: 'Size' }],
  images: [{ src: `https://cdn.example.com/${id}.png`, position: 1 }],
  variants: prices.map(([variantId, price]) => ({
    id: variantId,
    title: `V${variantId}`,
    option1: `S${variantId}`,
    price,
    available: true,
  })),
});

// Fake Shopify: each domain has a list of pages; an empty page ends the catalog.
let catalogs: Record<string, ShopifyProduct[][]> = {};
let failures: Record<string, ShopifyError> = {};
let failFromPage: Record<string, number> = {}; // fail only from this page on
const fakeShopify = {
  fetchProductsPage: (domain: string, page: number) => {
    if (failures[domain] && page >= (failFromPage[domain] ?? 1)) {
      return Promise.reject(failures[domain]);
    }
    return Promise.resolve(catalogs[domain]?.[page - 1] ?? []);
  },
};

describe('Import (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let imports: ImportService;
  const domains = ['import-test-a.example', 'import-test-b.example'];

  beforeAll(async () => {
    process.env.SHOPIFY_PAGE_DELAY_MS = '0'; // no waiting between pages in tests
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ShopifyClient)
      .useValue(fakeShopify)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    imports = app.get(ImportService);
  });

  beforeEach(async () => {
    catalogs = {};
    failures = {};
    failFromPage = {};
    await prisma.store.deleteMany({ where: { domain: { in: domains } } });
  });

  afterAll(async () => {
    await prisma.store.deleteMany({ where: { domain: { in: domains } } }); // cascade cleans the rest
    await app.close();
  });

  async function createStore(domain: string) {
    return prisma.store.create({ data: { domain, name: domain } });
  }

  // Start an import and wait until it is no longer RUNNING.
  async function importAndWait(storeId: number) {
    const run = await imports.startImport(storeId);
    for (let i = 0; i < 100; i++) {
      const current = await prisma.importRun.findUniqueOrThrow({
        where: { id: run.id },
      });
      if (current.status !== ImportStatus.RUNNING) return current;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('Import did not finish');
  }

  const historyOf = (storeId: number) =>
    prisma.priceHistory.findMany({
      where: { variant: { storeId } },
      include: { variant: { select: { shopifyId: true } } },
      orderBy: { id: 'asc' },
    });

  it('imports all pages, skips the duplicate, and writes starting prices', async () => {
    const store = await createStore(domains[0]);
    catalogs[domains[0]] = [
      [
        product(1, [
          [11, '112.00'],
          [12, '98.00'],
        ]),
        product(2, [[21, '50.00']]),
      ],
      [product(2, [[21, '50.00']]), product(3, [[31, '10.00']])], // product 2 again (catalog moved)
      // page 3 is empty -> stop
    ];

    const run = await importAndWait(store.id);

    expect(run).toMatchObject({
      status: 'SUCCESS',
      pagesCount: 2,
      productsCount: 3,
      variantsCount: 4,
    });
    expect(await prisma.product.count({ where: { storeId: store.id } })).toBe(
      3,
    );
    expect(await prisma.variant.count({ where: { storeId: store.id } })).toBe(
      4,
    );

    const savedStore = await prisma.store.findUniqueOrThrow({
      where: { id: store.id },
    });
    expect(savedStore).toMatchObject({
      status: StoreStatus.COMPLETED,
      productsCount: 3,
      lastError: null,
    });
    expect(savedStore.lastImportAt).not.toBeNull();

    const p1 = await prisma.product.findFirstOrThrow({
      where: { storeId: store.id, shopifyId: '1' },
    });
    expect(p1.minPrice?.toFixed(2)).toBe('98.00');
    expect(p1.lastPriceChangeAt).toBeNull(); // starting prices are not "changes"

    // One starting record per variant, with oldPrice = null.
    const history = await historyOf(store.id);
    expect(history).toHaveLength(4);
    expect(history.every((h) => h.oldPrice === null)).toBe(true);
  });

  it('re-import: no duplicates, and history only for the price that changed', async () => {
    const store = await createStore(domains[0]);
    catalogs[domains[0]] = [
      [
        product(1, [
          [11, '112.00'],
          [12, '98.00'],
        ]),
        product(2, [[21, '50.00']]),
      ],
    ];
    await importAndWait(store.id);

    // The store lowers ONE price. Everything else stays the same.
    catalogs[domains[0]] = [
      [
        product(1, [
          [11, '99.00'],
          [12, '98.00'],
        ]),
        product(2, [[21, '50.00']]),
      ],
    ];
    const run = await importAndWait(store.id);
    expect(run.status).toBe('SUCCESS');

    // Still 2 products and 3 variants: upserts, not new rows.
    expect(await prisma.product.count({ where: { storeId: store.id } })).toBe(
      2,
    );
    expect(await prisma.variant.count({ where: { storeId: store.id } })).toBe(
      3,
    );
    expect(
      await prisma.productImage.count({
        where: { product: { storeId: store.id } },
      }),
    ).toBe(2);

    // 3 starting records + exactly 1 change.
    const history = await historyOf(store.id);
    expect(history).toHaveLength(4);
    const change = history[3];
    expect(change.variant.shopifyId).toBe('11');
    expect(change.oldPrice?.toFixed(2)).toBe('112.00');
    expect(change.newPrice.toFixed(2)).toBe('99.00');

    const variant = await prisma.variant.findFirstOrThrow({
      where: { storeId: store.id, shopifyId: '11' },
    });
    expect(variant.price.toFixed(2)).toBe('99.00');

    const p1 = await prisma.product.findFirstOrThrow({
      where: { storeId: store.id, shopifyId: '1' },
    });
    const p2 = await prisma.product.findFirstOrThrow({
      where: { storeId: store.id, shopifyId: '2' },
    });
    expect(p1.lastPriceChangeAt).not.toBeNull(); // shows the "price changed" badge
    expect(p2.lastPriceChangeAt).toBeNull();

    // A third import with no changes writes nothing.
    await importAndWait(store.id);
    expect(await historyOf(store.id)).toHaveLength(4);
  });

  it('429 on page 2: keeps page 1, counts it, and explains it', async () => {
    const store = await createStore(domains[0]);
    catalogs[domains[0]] = [
      [product(1, [[11, '5.00']]), product(2, [[21, '6.00']])],
    ];
    failures[domains[0]] = new ShopifyError('RATE_LIMITED', 429);
    failFromPage[domains[0]] = 2;

    const run = await importAndWait(store.id);

    expect(run).toMatchObject({
      status: 'FAILED',
      pagesCount: 1,
      productsCount: 2,
    });
    const saved = await prisma.store.findUniqueOrThrow({
      where: { id: store.id },
    });
    expect(saved.status).toBe(StoreStatus.FAILED);
    expect(saved.productsCount).toBe(2); // page 1 is in the database
    expect(saved.lastError).toContain('2 products from 1 page(s) were saved');
  });

  it('one failing store does not affect another', async () => {
    const good = await createStore(domains[0]);
    const bad = await createStore(domains[1]);
    catalogs[domains[0]] = [[product(1, [[11, '5.00']])]];
    failures[domains[1]] = new ShopifyError('BLOCKED', 403);

    const [goodRun, badRun] = await Promise.all([
      importAndWait(good.id),
      importAndWait(bad.id),
    ]);

    expect(goodRun.status).toBe('SUCCESS');
    expect(badRun.status).toBe('FAILED');
    expect(badRun.error).toContain('blocks access');

    const badStore = await prisma.store.findUniqueOrThrow({
      where: { id: bad.id },
    });
    expect(badStore.status).toBe(StoreStatus.FAILED);
    expect(badStore.lastError).toContain('(HTTP 403)');
  });

  it('refuses a second import while one is running', async () => {
    const store = await createStore(domains[0]);
    catalogs[domains[0]] = [[product(1, [[11, '5.00']])]];
    const first = imports.startImport(store.id);
    await first;
    await expect(imports.startImport(store.id)).rejects.toMatchObject({
      response: { code: 'IMPORT_ALREADY_RUNNING' },
    });
    // let the first one finish before cleanup
    await new Promise((r) => setTimeout(r, 300));
  });
});
