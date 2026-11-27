import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { StatusKit } from '../../generated/prisma/enums';
import { CategoriesQuery, maxStock } from '../inventory/inventory.dto';

const supplied = (_object: unknown, value: unknown) => value !== undefined;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class KitsQuery extends CategoriesQuery {
  override pageSize = 4;
}

export class KitComponentDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsUUID()
  equipmentId!: string;

  @IsInt()
  @Min(1)
  @Max(maxStock)
  quantity!: number;
}

export class UpdateKitDto {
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

  @ValidateIf(supplied)
  @IsInt()
  @Min(0)
  @Max(999999999999)
  dailyRateCents?: number;

  @ValidateIf(supplied)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: KitComponentDto | null) => item?.equipmentId)
  @ValidateNested({ each: true })
  @Type(() => KitComponentDto)
  items?: KitComponentDto[];
}

export class CreateKitDto extends UpdateKitDto {
  @ValidateIf(() => true)
  declare name: string;
  @ValidateIf(() => true)
  declare dailyRateCents: number;
  @ValidateIf(() => true)
  declare items: KitComponentDto[];
}

export class KitStatusDto {
  @IsIn(Object.values(StatusKit))
  status!: StatusKit;
}
