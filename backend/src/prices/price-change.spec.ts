import { Prisma } from '../generated/prisma/client.js';
import { priceRecordFor } from './price-change.js';

const d = (value: string) => new Prisma.Decimal(value);

describe('priceRecordFor', () => {
  it('first import: starting record with oldPrice = null', () => {
    const record = priceRecordFor(null, d('98.00'));
    expect(record?.oldPrice).toBeNull();
    expect(record?.newPrice.toFixed(2)).toBe('98.00');
  });

  it('same price: no record', () => {
    expect(priceRecordFor(d('98.00'), d('98.00'))).toBeNull();
  });

  it('same value written differently: no record (98.0 equals 98.00)', () => {
    expect(priceRecordFor(d('98.0'), d('98.00'))).toBeNull();
  });

  it('price went down: record old and new', () => {
    const record = priceRecordFor(d('98.00'), d('85.00'));
    expect(record?.oldPrice?.toFixed(2)).toBe('98.00');
    expect(record?.newPrice.toFixed(2)).toBe('85.00');
  });

  it('price went up by one cent: still a change', () => {
    const record = priceRecordFor(d('0.10'), d('0.11'));
    expect(record).not.toBeNull();
  });
});
