import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StoreStatus, type Store } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ShopifyClient } from '../shopify/shopify.client.js';
import {
  ShopifyError,
  type ShopifyErrorCode,
} from '../shopify/shopify.errors.js';
import { CreateStoreDto } from './dto/create-store.dto.js';
import { normalizeDomain } from './normalize-domain.js';

// Problems that may go away if we try again later.
const TEMPORARY_ERRORS: ShopifyErrorCode[] = [
  'RATE_LIMITED',
  'TIMEOUT',
  'SERVER_ERROR',
];

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shopify: ShopifyClient,
  ) {}

  /**
   * Add a store:
   * 1. normalize the domain   2. reject duplicates
   * 3. check /products.json   4. read /meta.json   5. save
   */
  async create(dto: CreateStoreDto): Promise<Store> {
    // 1. "https://www.allbirds.com/" -> "allbirds.com"
    const domain = normalizeDomain(dto.domain);
    if (!domain) {
      throw new BadRequestException({
        code: 'INVALID_DOMAIN',
        message: `"${dto.domain}" is not a valid store domain.`,
      });
    }

    // 2. Same store twice? (cheap check before calling Shopify)
    const existing = await this.prisma.store.findUnique({ where: { domain } });
    if (existing) throw this.alreadyExists(domain);

    // 3. Does the store share its products? Ask for 1 product, no retries,
    //    so the user gets an answer in seconds (the import retries later).
    let status: StoreStatus = StoreStatus.PENDING;
    let lastError: string | null = null;
    try {
      await this.shopify.fetchProductsPage(domain, 1, {
        limit: 1,
        maxRetries: 0,
      });
    } catch (error) {
      if (!(error instanceof ShopifyError)) throw error; // a real bug: let the filter answer 500
      // The site doesn't exist at all: don't save it.
      if (error.code === 'UNREACHABLE') {
        throw new BadRequestException({
          code: 'STORE_UNREACHABLE',
          message: error.message,
        });
      }
      lastError = error.message;
      // Temporary problem (429, timeout, 5xx): save as PENDING, the import can try again.
      // Permanent problem (blocked, 404, HTML...): the task says to save it
      // with an error status and show the user a clear explanation.
      if (!TEMPORARY_ERRORS.includes(error.code)) status = StoreStatus.FAILED;
    }

    // 4. Name, currency, country (falls back to the domain as the name).
    const meta = await this.shopify.fetchMeta(domain);

    // 5. Save. The unique index on "domain" is the final guard: if two requests
    //    add the same store at the same moment, the second one fails here.
    try {
      return await this.prisma.store.create({
        data: { domain, ...meta, status, lastError },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw this.alreadyExists(domain); // P2002 = unique constraint failed
      }
      throw error;
    }
  }

  /** All stores, newest first, with status, products count and last import time. */
  findAll(): Promise<Store[]> {
    return this.prisma.store.findMany({ orderBy: { createdAt: 'desc' } });
  }

  /** One store, or 404. Used by other modules too (import). */
  async findOne(id: number): Promise<Store> {
    const store = await this.prisma.store.findUnique({ where: { id } });
    if (!store) throw this.notFound(id);
    return store;
  }

  /** Delete a store. Its products, variants, images, history and import runs go too (cascade). */
  async remove(id: number): Promise<void> {
    try {
      await this.prisma.store.delete({ where: { id } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw this.notFound(id); // P2025 = record not found
      }
      throw error;
    }
  }

  private alreadyExists(domain: string) {
    return new ConflictException({
      code: 'STORE_ALREADY_EXISTS',
      message: `Store "${domain}" has already been added.`,
    });
  }

  private notFound(id: number) {
    return new NotFoundException({
      code: 'STORE_NOT_FOUND',
      message: `Store ${id} not found.`,
    });
  }
}
