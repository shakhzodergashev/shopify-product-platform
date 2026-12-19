import { normalizeDomain } from './normalize-domain.js';

describe('normalizeDomain', () => {
  it.each([
    ['allbirds.com', 'allbirds.com'],
    ['www.allbirds.com', 'allbirds.com'],
    ['https://www.allbirds.com/', 'allbirds.com'],
    ['http://allbirds.com', 'allbirds.com'],
    ['HTTPS://AllBirds.com/shop', 'allbirds.com'],
    ['  colourpop.com  ', 'colourpop.com'],
    ['https://www.tentree.com/products.json?page=2', 'tentree.com'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeDomain(input)).toBe(expected);
  });

  it.each([[''], ['   '], ['not a domain'], ['localhost'], ['https://']])(
    'returns null for invalid input: "%s"',
    (input) => {
      expect(normalizeDomain(input)).toBeNull();
    },
  );
});
