import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { productNotFound } from '../products/products.service.js';

@Injectable()
export class PricesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Price history of every variant of a product, oldest first (ready for a table or chart). */
  async historyForProduct(productId: number) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        variants: {
          orderBy: { id: 'asc' },
          select: {
            id: true,
            title: true,
            price: true,
            priceHistory: {
              orderBy: [{ changedAt: 'asc' }, { id: 'asc' }],
              select: { oldPrice: true, newPrice: true, changedAt: true },
            },
          },
        },
      },
    });
    if (!product) throw productNotFound(productId);

    return {
      productId: product.id,
      variants: product.variants.map((v) => ({
        variantId: v.id,
        title: v.title,
        currentPrice: v.price.toFixed(2),
        history: v.priceHistory.map((h) => ({
          oldPrice: h.oldPrice?.toFixed(2) ?? null, // null = starting record
          newPrice: h.newPrice.toFixed(2),
          changedAt: h.changedAt,
        })),
      })),
    };
  }
}
