import { ConfigService } from '@nestjs/config';
import { ShopifyClient } from './shopify.client.js';
import { ShopifyError } from './shopify.errors.js';

// A test version that does not really wait between retries.
class TestClient extends ShopifyClient {
  waits: number[] = [];
  protected override sleep(ms: number) {
    this.waits.push(ms);
    return Promise.resolve();
  }
}

function makeClient() {
  const config = { get: () => undefined } as unknown as ConfigService; // use defaults
  return new TestClient(config);
}

// Fake fetch: answers with the given responses, one per call.
function mockFetch(...responses: (Response | Error)[]) {
  const fn = vi.fn();
  for (const r of responses) {
    if (r instanceof Error) fn.mockRejectedValueOnce(r);
    else fn.mockResolvedValueOnce(r);
  }
  vi.stubGlobal('fetch', fn);
  return fn;
}

const json = (
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) => new Response(JSON.stringify(body), { status, headers });

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ShopifyError);
  await promise.catch((e: ShopifyError) => expect(e.code).toBe(code));
}

describe('ShopifyClient', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns the products of a page', async () => {
    const fetch = mockFetch(json({ products: [{ id: 1, title: 'Shoe' }] }));
    const products = await makeClient().fetchProductsPage('allbirds.com', 2);
    expect(products).toEqual([{ id: 1, title: 'Shoe' }]);
    expect(fetch.mock.calls[0][0]).toBe(
      'https://allbirds.com/products.json?limit=250&page=2',
    );
  });

  it.each([
    [401, 'BLOCKED'],
    [403, 'BLOCKED'],
    [404, 'NOT_FOUND'],
    [418, 'HTTP_ERROR'],
  ])('HTTP %i -> %s (no retry)', async (status, code) => {
    const fetch = mockFetch(json({}, status));
    await expectCode(makeClient().fetchProductsPage('x.com', 1), code);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('HTML instead of JSON -> NOT_JSON', async () => {
    mockFetch(new Response('<html>Password page</html>', { status: 200 }));
    await expectCode(makeClient().fetchProductsPage('x.com', 1), 'NOT_JSON');
  });

  it('JSON without a products list -> INVALID_RESPONSE', async () => {
    mockFetch(json({ hello: 'world' }));
    await expectCode(
      makeClient().fetchProductsPage('x.com', 1),
      'INVALID_RESPONSE',
    );
  });

  it('429 then 200 -> retries and succeeds, using Retry-After', async () => {
    const client = makeClient();
    const fetch = mockFetch(
      json({}, 429, { 'Retry-After': '2' }),
      json({ products: [] }),
    );
    await expect(client.fetchProductsPage('x.com', 1)).resolves.toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(client.waits).toEqual([2000]);
  });

  it('429 every time -> RATE_LIMITED after 3 retries with backoff 1s, 2s, 4s', async () => {
    const client = makeClient();
    const fetch = mockFetch(...Array.from({ length: 4 }, () => json({}, 429)));
    await expectCode(client.fetchProductsPage('x.com', 1), 'RATE_LIMITED');
    expect(fetch).toHaveBeenCalledTimes(4); // 1 try + 3 retries
    expect(client.waits).toEqual([1000, 2000, 4000]);
  });

  it('maxRetries: 0 -> fails fast on 429 without waiting', async () => {
    const client = makeClient();
    const fetch = mockFetch(json({}, 429));
    await expectCode(
      client.fetchProductsPage('x.com', 1, { limit: 1, maxRetries: 0 }),
      'RATE_LIMITED',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(client.waits).toEqual([]);
  });

  it('timeout -> TIMEOUT', async () => {
    mockFetch(new DOMException('timed out', 'TimeoutError'));
    await expectCode(makeClient().fetchProductsPage('x.com', 1), 'TIMEOUT');
  });

  it('network failure -> UNREACHABLE', async () => {
    mockFetch(new TypeError('fetch failed'));
    await expectCode(
      makeClient().fetchProductsPage('nope.invalid', 1),
      'UNREACHABLE',
    );
  });

  it('meta.json failure falls back to the domain as the name', async () => {
    mockFetch(json({}, 404));
    await expect(makeClient().fetchMeta('x.com')).resolves.toEqual({
      name: 'x.com',
      currency: null,
      country: null,
    });
  });
});
