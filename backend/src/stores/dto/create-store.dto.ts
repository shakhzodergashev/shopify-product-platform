import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// Body of POST /stores: { "domain": "allbirds.com" }
// Any format is fine here ("https://www.allbirds.com/"); the service normalizes it.
export class CreateStoreDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  domain: string;
}
