import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const SORT_OPTIONS = [
  'price_asc',
  'price_desc',
  'title_asc',
  'title_desc',
] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

// Query string of GET /products. Everything arrives as text from the URL,
// so @Type / @Transform turn it into numbers, booleans and arrays first.
//   /products?search=runner&storeIds=1,2&minPrice=50&maxPrice=150&available=true&sort=price_asc&page=2
export class ListProductsQuery {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  // "1,2" or ?storeIds=1&storeIds=2 -> [1, 2]
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    (Array.isArray(value) ? value : String(value).split(','))
      .filter((v) => v !== '')
      .map(Number),
  )
  @IsArray()
  @IsInt({ each: true })
  storeIds?: number[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  // Only "true" or "false". (Boolean("false") would be true, so no @Type here.)
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  available?: boolean;

  @IsOptional()
  @IsIn(SORT_OPTIONS)
  sort: SortOption = 'title_asc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100) // never return an unbounded list
  limit: number = 24;
}
