import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { zonedTimestamp } from '../../common/rental-timestamp';
import { maxQuoteCents } from './quote-calculations';

const supplied = (_object: unknown, value: unknown) => value !== undefined;
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.toLowerCase() : value;
export const quoteStatuses = [
  'draft',
  'sent',
  'approved',
  'declined',
  'cancelled',
] as const;

export class QuotesQuery {
  @IsString()
  @MaxLength(150)
  search = '';

  @IsIn(['all', ...quoteStatuses])
  status: 'all' | (typeof quoteStatuses)[number] = 'all';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;

  @Type(() => Number)
  @IsIn([7, 15, 30])
  pageSize = 7;
}

export class QuoteLineDto {
  @ValidateIf(supplied)
  @Transform(lower)
  @IsUUID()
  id?: string;

  @ValidateIf(supplied)
  @Transform(lower)
  @IsUUID()
  equipmentId?: string;

  @ValidateIf(supplied)
  @Transform(lower)
  @IsUUID()
  kitId?: string;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  quantity!: number;

  @ValidateIf(supplied)
  @IsInt()
  @Min(0)
  @Max(maxQuoteCents)
  unitPriceCents?: number;
}

export class QuoteFieldsDto {
  @ValidateIf(supplied)
  @Transform(lower)
  @IsUUID()
  clientId?: string;

  @ValidateIf(supplied)
  @Transform(lower)
  @IsUUID()
  eventId?: string;

  @ValidateIf(supplied)
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  startAt?: string;

  @ValidateIf(supplied)
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  endAt?: string;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @ValidateIf(supplied)
  @IsArray()
  @ArrayMinSize(1)
  @Type(() => QuoteLineDto)
  @ValidateNested({ each: true })
  lines?: QuoteLineDto[];
}

export class CreateQuoteDto extends QuoteFieldsDto {
  @ValidateIf(() => true)
  declare clientId: string;
  @ValidateIf(() => true)
  declare eventId: string;
  @ValidateIf(() => true)
  declare startAt: string;
  @ValidateIf(() => true)
  declare endAt: string;
  @ValidateIf(() => true)
  declare lines: QuoteLineDto[];
}

export class UpdateQuoteDto extends QuoteFieldsDto {
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  version!: string;
}

export class QuoteVersionDto {
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  version!: string;
}

export class RefreshQuoteDto extends QuoteVersionDto {
  @ValidateIf(supplied)
  @IsBoolean()
  restorePrice?: boolean;
}
