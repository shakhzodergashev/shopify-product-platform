import { Prisma } from '../generated/prisma/client.js';

type Decimal = Prisma.Decimal;

export interface PriceRecord {
  oldPrice: Decimal | null;
  newPrice: Decimal;
}

/**
 * THE price tracking rule. Decides if this import must add a PriceHistory row.
 *
 *   lastRecorded = the newest price in PriceHistory for this variant
 *                  (null = the variant has no history yet: first import)
 *
 *   no history yet         -> starting record  { oldPrice: null, newPrice }
 *   price is the same      -> null (write nothing)
 *   price is different     -> { oldPrice: lastRecorded, newPrice }
 *
 * Decimal.equals() compares exact money values: 98.00 equals 98.0.
 * (With floats, tiny rounding errors could create fake "changes".)
 */
export function priceRecordFor(
  lastRecorded: Decimal | null,
  current: Decimal,
): PriceRecord | null {
  if (lastRecorded === null) return { oldPrice: null, newPrice: current };
  if (lastRecorded.equals(current)) return null;
  return { oldPrice: lastRecorded, newPrice: current };
}
