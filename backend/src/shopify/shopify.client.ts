import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ShopifyError } from './shopify.errors.js';
import type {
  ShopifyMeta,
  ShopifyProduct,
  ShopifyProductsResponse,
  StoreMeta,
} from './shopify.types.js';

// The ONLY place in the app that talks to Shopify over HTTP.
// It turns every possible failure into a ShopifyError with a clear code.
@Injectable()
export class ShopifyClient {
  private readonly logger = new Logger(ShopifyClient.name);
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(config: ConfigService) {
    // Values come from .env, with safe defaults.
    this.timeoutMs = Number(config.get('SHOPIFY_TIMEOUT_MS') ?? 15000);
    this.maxRetries = Number(config.get('SHOPIFY_MAX_RETRIES') ?? 3);
  }

  /**
   * One page of products: /products.json?limit=250&page=N
   * options.maxRetries: override the retry count (0 = answer fast, used when adding a store).
   */
  async fetchProductsPage(
    domain: string,
    page: number,
    options: { limit?: number; maxRetries?: number } = {},
  ): Promise<ShopifyProduct[]> {
    const limit = options.limit ?? 250;
    const data = await this.getJson<ShopifyProductsResponse>(
      domain,
      `/products.json?limit=${limit}&page=${page}`,
      options.maxRetries ?? this.maxRetries,
    );
    // JSON is not enough: it must have a "products" list.
    if (!data || !Array.isArray(data.products)) {
      throw new ShopifyError('INVALID_RESPONSE');
    }
    return data.products;
  }

  /** Store name, currency and country from /meta.json. Falls back to the domain as the name. */
  async fetchMeta(domain: string): Promise<StoreMeta> {
    try {
      // No retries: meta.json is optional, so don't make the user wait for it.
      const meta = await this.getJson<ShopifyMeta>(domain, '/meta.json', 0);
      return {
        name: meta?.name?.trim() || domain,
        currency: meta?.currency ?? null,
        country: meta?.country ?? null,
      };
    } catch (error) {
      // meta.json is "nice to have": if it fails, we still know the domain.
      this.logger.warn(
        `meta.json failed for ${domain}: ${(error as Error).message}`,
      );
      return { name: domain, currency: null, country: null };
    }
  }

  /**
   * GET https://{domain}{path} and parse JSON.
   * - timeout for every request
   * - 429 and 5xx: wait and retry (exponential backoff: 1s, 2s, 4s... or the store's Retry-After)
   * - everything else: a ShopifyError with a clear code
   */
  private async getJson<T>(
    domain: string,
    path: string,
    maxRetries: number,
  ): Promise<T> {
    const url = `https://${domain}${path}`;

    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(url, {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Mozilla/5.0 (compatible; ProductPlatform/1.0)',
          },
          signal: AbortSignal.timeout(this.timeoutMs), // cancels the request after timeoutMs
        });
      } catch (error) {
        const name = (error as Error).name;
        if (name === 'TimeoutError' || name === 'AbortError')
          throw new ShopifyError('TIMEOUT');
        throw new ShopifyError('UNREACHABLE'); // DNS failure, refused connection, etc.
      }

      const status = response.status;

      // Temporary problems: wait and try again (only a few times).
      if (status === 429 || status >= 500) {
        if (attempt < maxRetries) {
          const waitMs = this.retryDelayMs(
            attempt,
            response.headers.get('retry-after'),
          );
          this.logger.warn(
            `${url} -> ${status} (Retry-After: ${response.headers.get('retry-after') ?? 'none'}), retry ${attempt + 1} in ${waitMs}ms`,
          );
          await this.sleep(waitMs);
          continue;
        }
        throw new ShopifyError(
          status === 429 ? 'RATE_LIMITED' : 'SERVER_ERROR',
          status,
        );
      }

      if (status === 401 || status === 403)
        throw new ShopifyError('BLOCKED', status);
      if (status === 404) throw new ShopifyError('NOT_FOUND', status);
      if (!response.ok) throw new ShopifyError('HTTP_ERROR', status);

      // Some stores answer 200 with an HTML page (a login or password page).
      const text = await response.text();
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new ShopifyError('NOT_JSON', status);
      }
    }
  }

  /** Exponential backoff: 1s, 2s, 4s... Uses the store's Retry-After header when it sends one. */
  private retryDelayMs(attempt: number, retryAfter: string | null): number {
    const seconds = Number(retryAfter);
    if (retryAfter && Number.isFinite(seconds) && seconds >= 0) {
      // Wait as long as the store asks (it knows its own limits), up to 2 minutes.
      return Math.min(seconds * 1000, 120_000);
    }
    return 1000 * 2 ** attempt;
  }

  // Separate method so tests can replace it and not really wait.
  protected sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
