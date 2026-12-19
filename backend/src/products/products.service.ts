import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ListProductsQuery,
  type SortOption,
} from './dto/list-products.query.js';

// A product counts as "recently changed price" for this many days (catalog badge).
export const RECENT_PRICE_CHANGE_DAYS = 7;

// Each sort option -> Prisma orderBy. "id" at the end makes the order stable,
// so pagination never shows the same product on two pages.
const ORDER_BY: Record<SortOption, Prisma.ProductOrderByWithRelationInput[]> = {
  price_asc: [{ minPrice: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
  price_desc: [{ minPrice: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
  title_asc: [{ title: 'asc' }, { id: 'asc' }],
  title_desc: [{ title: 'desc' }, { id: 'asc' }],
};

// Exact money as a string with 2 decimals ("98.00"). Never a float.
const money = (value: Prisma.Decimal | null) => value?.toFixed(2) ?? null;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  /** One page of products + the total count, with search, filters and sorting. */
  async findAll(query: ListProductsQuery) {
    const {
      search,
      storeIds,
      minPrice,
      maxPrice,
      available,
      sort,
      page,
      limit,
    } = query;

    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      throw new BadRequestException({
        code: 'INVALID_PRICE_RANGE',
        message: 'minPrice cannot be greater than maxPrice.',
      });
    }

    // Build the WHERE part only from the filters that were sent.
    const where: Prisma.ProductWhereInput = {
      ...(search && {
        title: { contains: search.trim(), mode: 'insensitive' },
      }),
      ...(storeIds?.length && { storeId: { in: storeIds } }),
      ...((minPrice !== undefined || maxPrice !== undefined) && {
        minPrice: {
          ...(minPrice !== undefined && { gte: minPrice }),
          ...(maxPrice !== undefined && { lte: maxPrice }),
        },
      }),
      ...(available !== undefined && { available }),
    };

    // Both queries in one transaction, so the page and the total match.
    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: ORDER_BY[sort],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          title: true,
          handle: true,
          vendor: true,
          minPrice: true,
          available: true,
          lastPriceChangeAt: true,
          store: {
            select: { id: true, name: true, domain: true, currency: true },
          },
          images: {
            orderBy: { position: 'asc' },
            take: 1,
            select: { src: true },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    const recentSince = new Date(
      Date.now() - RECENT_PRICE_CHANGE_DAYS * 24 * 60 * 60 * 1000,
    );

    return {
      data: products.map((p) => ({
        id: p.id,
        title: p.title,
        handle: p.handle,
        vendor: p.vendor,
        price: money(p.minPrice), // lowest variant price
        available: p.available,
        image: p.images[0]?.src ?? null,
        store: p.store,
        lastPriceChangeAt: p.lastPriceChangeAt,
        recentPriceChange:
          p.lastPriceChangeAt !== null && p.lastPriceChangeAt >= recentSince,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /** One product with all images and variants. */
  async findOne(id: number) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        store: {
          select: { id: true, name: true, domain: true, currency: true },
        },
        images: {
          orderBy: { position: 'asc' },
          select: { src: true, position: true },
        },
        variants: { orderBy: { id: 'asc' } },
      },
    });
    if (!product) throw productNotFound(id);

    // Our own response shape: the frontend never sees raw Shopify or Prisma objects.
    return {
      id: product.id,
      shopifyId: product.shopifyId,
      title: product.title,
      handle: product.handle,
      vendor: product.vendor,
      productType: product.productType,
      description: product.description,
      tags: product.tags,
      price: money(product.minPrice),
      available: product.available,
      lastPriceChangeAt: product.lastPriceChangeAt,
      shopifyCreatedAt: product.shopifyCreatedAt,
      shopifyUpdatedAt: product.shopifyUpdatedAt,
      store: product.store,
      images: product.images,
      variants: product.variants.map((v) => ({
        id: v.id,
        shopifyId: v.shopifyId,
        title: v.title,
        sku: v.sku,
        price: money(v.price),
        compareAtPrice: money(v.compareAtPrice),
        available: v.available,
        options: v.options,
      })),
    };
  }
}

export function productNotFound(id: number) {
  return new NotFoundException({
    code: 'PRODUCT_NOT_FOUND',
    message: `Product ${id} not found.`,
  });
}
