import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ImportStatus,
  Prisma,
  StoreStatus,
  type ImportRun,
} from '../generated/prisma/client.js';
import { priceRecordFor } from '../prices/price-change.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ShopifyClient } from '../shopify/shopify.client.js';
import { ShopifyError } from '../shopify/shopify.errors.js';
import { StoresService } from '../stores/stores.service.js';
import {
  normalizeProduct,
  type NormalizedProduct,
} from './shopify-normalizer.js';

// Safety net: stop if a store never returns an empty page (250 x 400 = 100,000 products).
const MAX_PAGES = 400;

@Injectable()
export class ImportService implements OnModuleInit {
  private readonly logger = new Logger(ImportService.name);
  private readonly pageDelayMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly shopify: ShopifyClient,
    private readonly stores: StoresService,
    config: ConfigService,
  ) {
    // 2s between pages: real stores rate-limit (429) fast requests after 1-2 pages.
    this.pageDelayMs = Number(config.get('SHOPIFY_PAGE_DELAY_MS') ?? 2000);
  }

  // If the server stopped in the middle of an import, those runs can never finish.
  // Mark them as failed on startup, so no store stays "IMPORTING" forever.
  async onModuleInit() {
    const message = 'Interrupted: the server restarted during the import.';
    await this.prisma.importRun.updateMany({
      where: { status: ImportStatus.RUNNING },
      data: {
        status: ImportStatus.FAILED,
        finishedAt: new Date(),
        error: message,
      },
    });
    await this.prisma.store.updateMany({
      where: { status: StoreStatus.IMPORTING },
      data: { status: StoreStatus.FAILED, lastError: message },
    });
  }

  /** Starts an import in the background and returns its ImportRun right away. */
  async startImport(storeId: number): Promise<ImportRun> {
    const store = await this.stores.findOne(storeId); // 404 if missing

    // Flip to IMPORTING only if it isn't already. Done in ONE query, so two
    // clicks at the same moment can't start two imports of the same store.
    const { count } = await this.prisma.store.updateMany({
      where: { id: storeId, status: { not: StoreStatus.IMPORTING } },
      data: { status: StoreStatus.IMPORTING },
    });
    if (count === 0) {
      throw new ConflictException({
        code: 'IMPORT_ALREADY_RUNNING',
        message: `An import for "${store.domain}" is already running.`,
      });
    }

    const run = await this.prisma.importRun.create({ data: { storeId } });

    // NOT awaited: the HTTP request ends now, the import keeps running.
    // runImport catches every error itself, so it can never crash the app.
    void this.runImport(store.id, store.domain, run.id);

    return run;
  }

  /** Latest import runs of a store (for status and progress in the UI). */
  async findRuns(storeId: number): Promise<ImportRun[]> {
    await this.stores.findOne(storeId); // 404 if missing
    return this.prisma.importRun.findMany({
      where: { storeId },
      orderBy: { startedAt: 'desc' },
      take: 20,
    });
  }

  private async runImport(storeId: number, domain: string, runId: number) {
    const seen = new Set<string>(); // Shopify ids already saved in THIS run
    let variantsCount = 0;
    let pagesCount = 0;

    try {
      // Keep asking for pages until Shopify returns an empty list.
      for (let page = 1; ; page++) {
        if (page > MAX_PAGES) {
          throw new Error(
            `Stopped after ${MAX_PAGES} pages (the store never returned an empty page).`,
          );
        }

        const rawProducts = await this.shopify.fetchProductsPage(domain, page);
        if (rawProducts.length === 0) break; // the end of the catalog

        // If the catalog changes during the import, a product can move to the
        // next page and show up twice. Upserts already prevent duplicates in
        // the database; here we also skip it, so the counts stay correct.
        const products = rawProducts
          .map(normalizeProduct)
          .filter(
            (p): p is NormalizedProduct => p !== null && !seen.has(p.shopifyId),
          );

        await this.savePage(storeId, products);

        products.forEach((p) => seen.add(p.shopifyId));
        variantsCount += products.reduce(
          (sum, p) => sum + p.variants.length,
          0,
        );
        pagesCount = page;

        // Progress, visible while the import runs (GET /stores/:id/imports).
        await this.prisma.importRun.update({
          where: { id: runId },
          data: { pagesCount, productsCount: seen.size, variantsCount },
        });

        await this.sleep(this.pageDelayMs); // be polite to the store
      }

      const productsCount = await this.prisma.product.count({
        where: { storeId },
      });
      const now = new Date();
      await this.prisma.$transaction([
        this.prisma.importRun.update({
          where: { id: runId },
          data: { status: ImportStatus.SUCCESS, finishedAt: now },
        }),
        this.prisma.store.update({
          where: { id: storeId },
          data: {
            status: StoreStatus.COMPLETED,
            lastImportAt: now,
            lastError: null,
            productsCount,
          },
        }),
      ]);
      this.logger.log(
        `${domain}: imported ${seen.size} products, ${variantsCount} variants, ${pagesCount} pages`,
      );
    } catch (error) {
      // ShopifyError already has a clear message for the user.
      const message =
        error instanceof ShopifyError
          ? error.message
          : `Unexpected error during import: ${(error as Error).message}`;
      this.logger.error(`${domain}: import failed: ${message}`);

      // Pages saved before the error stay in the database (each page is its own
      // transaction), so the store's count must show them too.
      const productsCount = await this.prisma.product
        .count({ where: { storeId } })
        .catch(() => 0);
      const storeMessage =
        seen.size > 0
          ? `${message} ${seen.size} products from ${pagesCount} page(s) were saved before the error.`
          : message;

      const now = new Date();
      await this.prisma
        .$transaction([
          this.prisma.importRun.update({
            where: { id: runId },
            data: {
              status: ImportStatus.FAILED,
              finishedAt: now,
              error: message,
              pagesCount,
              productsCount: seen.size,
              variantsCount,
            },
          }),
          this.prisma.store.update({
            where: { id: storeId },
            data: {
              status: StoreStatus.FAILED,
              lastError: storeMessage,
              lastImportAt: now,
              productsCount,
            },
          }),
        ])
        // e.g. the store was deleted during the import: nothing left to update.
        .catch((e: Error) =>
          this.logger.warn(`Could not save the failure: ${e.message}`),
        );
    }
  }

  /**
   * Saves one page of products in ONE transaction: all of it or nothing.
   * - products and variants: upsert on (storeId, shopifyId) -> no duplicates
   * - images: replaced (they are not history)
   * - price history: append-only, only when priceRecordFor() says so
   */
  private async savePage(storeId: number, products: NormalizedProduct[]) {
    if (products.length === 0) return;

    await this.prisma.$transaction(
      async (tx) => {
        // 1. The last recorded price of every variant on this page (2 queries for the whole page).
        const lastPrices = await this.lastRecordedPrices(tx, storeId, products);
        const now = new Date();
        const history: Prisma.PriceHistoryCreateManyInput[] = [];

        for (const product of products) {
          // 2. Decide the price records BEFORE saving, so we know if the product's price really changed.
          const decisions = product.variants.map((variant) => ({
            variant,
            record: priceRecordFor(
              lastPrices.get(variant.shopifyId) ?? null,
              variant.price,
            ),
          }));
          // A starting record (oldPrice null) is not a "change".
          const priceChanged = decisions.some(
            (d) => d.record !== null && d.record.oldPrice !== null,
          );

          // 3. Product: create it, or update it if it already exists in this store.
          const data = {
            title: product.title,
            handle: product.handle,
            vendor: product.vendor,
            productType: product.productType,
            description: product.description,
            tags: product.tags,
            minPrice: product.minPrice,
            available: product.available,
            shopifyCreatedAt: product.shopifyCreatedAt,
            shopifyUpdatedAt: product.shopifyUpdatedAt,
          };
          const saved = await tx.product.upsert({
            where: {
              storeId_shopifyId: { storeId, shopifyId: product.shopifyId },
            },
            create: {
              storeId,
              shopifyId: product.shopifyId,
              ...data,
              lastPriceChangeAt: priceChanged ? now : null,
            },
            // Only move lastPriceChangeAt forward on a real change; never clear it.
            update: {
              ...data,
              ...(priceChanged ? { lastPriceChangeAt: now } : {}),
            },
            select: { id: true },
          });

          // 4. Images: simplest correct way is replace all.
          await tx.productImage.deleteMany({ where: { productId: saved.id } });
          if (product.images.length > 0) {
            await tx.productImage.createMany({
              data: product.images.map((img) => ({
                productId: saved.id,
                ...img,
              })),
            });
          }

          // 5. Variants: upsert each, then queue its price record (if any).
          for (const { variant, record } of decisions) {
            const variantData = {
              productId: saved.id,
              title: variant.title,
              sku: variant.sku,
              price: variant.price,
              compareAtPrice: variant.compareAtPrice,
              available: variant.available,
              options: variant.options,
            };
            const savedVariant = await tx.variant.upsert({
              where: {
                storeId_shopifyId: { storeId, shopifyId: variant.shopifyId },
              },
              create: { storeId, shopifyId: variant.shopifyId, ...variantData },
              update: variantData,
              select: { id: true },
            });
            if (record) {
              history.push({
                variantId: savedVariant.id,
                oldPrice: record.oldPrice,
                newPrice: record.newPrice,
                changedAt: now,
              });
            }
          }
        }

        // 6. Price history: INSERT only. Never update or delete.
        if (history.length > 0) {
          await tx.priceHistory.createMany({ data: history });
        }
      },
      { timeout: 120_000 }, // a page of 250 products with variants can take a few seconds
    );
  }

  /** shopifyVariantId -> newest price in PriceHistory, for the variants on this page. */
  private async lastRecordedPrices(
    tx: Prisma.TransactionClient,
    storeId: number,
    products: NormalizedProduct[],
  ): Promise<Map<string, Prisma.Decimal>> {
    const shopifyIds = products.flatMap((p) =>
      p.variants.map((v) => v.shopifyId),
    );
    const existing = await tx.variant.findMany({
      where: { storeId, shopifyId: { in: shopifyIds } },
      select: { id: true, shopifyId: true },
    });
    if (existing.length === 0) return new Map(); // first import: nothing recorded yet

    const latest = await tx.priceHistory.findMany({
      where: { variantId: { in: existing.map((v) => v.id) } },
      orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
      distinct: ['variantId'], // keeps the first (= newest) row per variant
      select: { variantId: true, newPrice: true },
    });

    const shopifyIdByVariantId = new Map(
      existing.map((v) => [v.id, v.shopifyId]),
    );
    return new Map(
      latest.map((h) => [shopifyIdByVariantId.get(h.variantId)!, h.newPrice]),
    );
  }

  // Separate method so tests can skip the real waiting.
  protected sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
