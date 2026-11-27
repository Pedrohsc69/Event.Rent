import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { StatusEvento } from '../../generated/prisma/enums';
import { zonedTimestamp } from '../../common/rental-timestamp';
import { CatalogFilters } from '../inventory/inventory.dto';

const supplied = (_object: unknown, value: unknown) => value !== undefined;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class EventsQuery extends CatalogFilters {
  @Type(() => Number)
  @IsIn([7, 15, 30])
  pageSize = 7;
}

export class UpdateEventDto {
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  description?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(250)
  location?: string | null;

  @ValidateIf(supplied)
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  startAt?: string;

  @ValidateIf(supplied)
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  endAt?: string;
}

export class CreateEventDto extends UpdateEventDto {
  @IsUUID()
  clientId!: string;

  @ValidateIf(() => true)
  declare name: string;
  @ValidateIf(() => true)
  declare startAt: string;
  @ValidateIf(() => true)
  declare endAt: string;
}

export class EventOptionsQuery {
  @IsUUID()
  clientId!: string;
}

export class EventStatusDto {
  @IsIn(Object.values(StatusEvento))
  status!: StatusEvento;
}
