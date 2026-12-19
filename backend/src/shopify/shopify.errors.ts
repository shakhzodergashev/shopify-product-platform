// Every problem we can have when talking to a Shopify store gets one clear code
// and a message a normal user can understand.
export type ShopifyErrorCode =
  | 'UNREACHABLE' // DNS / network failure: the site does not answer at all
  | 'TIMEOUT' // the site answered too slowly
  | 'BLOCKED' // 401 / 403: the store does not allow access
  | 'NOT_FOUND' // 404: no public products endpoint
  | 'RATE_LIMITED' // 429: too many requests, even after retries
  | 'SERVER_ERROR' // 5xx: the store's server failed, even after retries
  | 'NOT_JSON' // HTML (or something else) instead of JSON
  | 'INVALID_RESPONSE' // JSON, but not the shape we expect
  | 'HTTP_ERROR'; // any other unexpected status

const MESSAGES: Record<ShopifyErrorCode, string> = {
  UNREACHABLE: 'The store could not be reached. Check the domain.',
  TIMEOUT: 'The store took too long to respond.',
  BLOCKED: 'The store blocks access to its public product data (401/403).',
  NOT_FOUND:
    'The store has no public products endpoint (404). It may not be a Shopify store.',
  RATE_LIMITED: 'The store is limiting our requests (429). Try again later.',
  SERVER_ERROR: 'The store’s server returned an error. Try again later.',
  NOT_JSON: 'The store returned a web page instead of product data.',
  INVALID_RESPONSE: 'The store returned data in an unexpected format.',
  HTTP_ERROR: 'The store returned an unexpected response.',
};

export class ShopifyError extends Error {
  constructor(
    public readonly code: ShopifyErrorCode,
    public readonly status?: number, // the HTTP status, when there was one
  ) {
    super(MESSAGES[code] + (status ? ` (HTTP ${status})` : ''));
    this.name = 'ShopifyError';
  }
}
