import type { ShopifyProduct } from '../shopify/shopify.types.js';
import {
  normalizeProduct,
  normalizeTags,
  parsePrice,
} from './shopify-normalizer.js';

// Shortened from a real product: https://www.allbirds.com/products.json (2026-12-18)
const allbirdsProduct: ShopifyProduct = {
  id: 7216610836560,
  title: "Men's Wool Cruiser Waterproof - Dark Grey (Light Grey Sole)",
  handle: 'mens-wool-cruiser-waterproof-dark-grey',
  body_html: '<p>Cruise into stormy season in style.</p>',
  created_at: '2025-09-04T09:03:28-07:00',
  updated_at: '2026-12-17T12:51:35-08:00',
  vendor: 'Allbirds',
  product_type: 'Shoes',
  tags: ['shoes', 'FINAL SALE'],
  variants: [
    {
      id: 41325624033360,
      title: '8',
      option1: '8',
      option2: null,
      option3: null,
      sku: 'A11660M080',
      available: false,
      price: '112.00',
      compare_at_price: '140.00',
    },
    {
      id: 41325624066128,
      title: '9',
      option1: '9',
      option2: null,
      option3: null,
      sku: '', // empty SKU must become null
      available: true,
      price: '98.50',
      compare_at_price: null, // missing compare-at price must not break
    },
  ],
  images: [
    { src: 'https://cdn.shopify.com/a.png', position: 1 },
    { src: 'https://cdn.shopify.com/b.png', position: 2 },
  ],
  options: [{ name: 'Size', position: 1 }],
};

describe('normalizeProduct', () => {
  const p = normalizeProduct(allbirdsProduct)!;

  it('maps the product fields', () => {
    expect(p.shopifyId).toBe('7216610836560'); // string, not number
    expect(p.title).toBe(allbirdsProduct.title);
    expect(p.handle).toBe('mens-wool-cruiser-waterproof-dark-grey');
    expect(p.vendor).toBe('Allbirds');
    expect(p.productType).toBe('Shoes');
    expect(p.description).toBe('<p>Cruise into stormy season in style.</p>');
    expect(p.tags).toEqual(['shoes', 'FINAL SALE']);
    expect(p.shopifyCreatedAt?.toISOString()).toBe('2025-09-04T16:03:28.000Z');
    expect(p.images).toEqual([
      { src: 'https://cdn.shopify.com/a.png', position: 1 },
      { src: 'https://cdn.shopify.com/b.png', position: 2 },
    ]);
  });

  it('minPrice is the lowest variant price; available if ANY variant is', () => {
    expect(p.minPrice?.toString()).toBe('98.5');
    expect(p.available).toBe(true);
  });

  it('maps variants, with option names from the product', () => {
    const [v8, v9] = p.variants;
    expect(v8.shopifyId).toBe('41325624033360');
    expect(v8.price.toFixed(2)).toBe('112.00');
    expect(v8.compareAtPrice?.toFixed(2)).toBe('140.00');
    expect(v8.sku).toBe('A11660M080');
    expect(v8.available).toBe(false);
    expect(v8.options).toEqual({ Size: '8' });

    expect(v9.sku).toBeNull();
    expect(v9.compareAtPrice).toBeNull();
  });

  it('survives a product with almost nothing in it', () => {
    const bare = normalizeProduct({ id: 1 })!;
    expect(bare).toMatchObject({
      shopifyId: '1',
      title: 'Untitled product',
      handle: '1',
      vendor: null,
      tags: [],
      minPrice: null,
      available: false,
      images: [],
      variants: [],
    });
  });

  it('skips a variant without a valid price, keeps the others', () => {
    const product = normalizeProduct({
      id: 1,
      variants: [
        { id: 10, price: 'abc' },
        { id: 11, price: '5.00' },
      ],
    })!;
    expect(product.variants.map((v) => v.shopifyId)).toEqual(['11']);
    expect(product.minPrice?.toFixed(2)).toBe('5.00');
  });

  it('uses "Option N" when the store gives no option name', () => {
    const product = normalizeProduct({
      id: 1,
      variants: [{ id: 10, price: '1.00', option1: 'Red', option2: 'L' }],
    })!;
    expect(product.variants[0].options).toEqual({
      'Option 1': 'Red',
      'Option 2': 'L',
    });
  });

  it('returns null for a product without an id', () => {
    expect(normalizeProduct({} as ShopifyProduct)).toBeNull();
  });
});

describe('parsePrice', () => {
  it.each([
    ['98.00', '98.00'],
    ['0.1', '0.10'],
    ['19.999', '20.00'],
  ])('%s -> %s', (input, expected) => {
    expect(parsePrice(input)?.toFixed(2)).toBe(expected);
  });

  it.each([[null], [undefined], [''], ['abc'], ['-5']])(
    '%s -> null',
    (input) => {
      expect(parsePrice(input)).toBeNull();
    },
  );
});

describe('normalizeTags', () => {
  it('accepts an array or a comma-separated string', () => {
    expect(normalizeTags(['a', ' b ', ''])).toEqual(['a', 'b']);
    expect(normalizeTags('a, b ,c')).toEqual(['a', 'b', 'c']);
    expect(normalizeTags(null)).toEqual([]);
  });
});
