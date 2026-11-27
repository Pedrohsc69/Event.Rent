import { Transform, Type } from 'class-transformer';
import {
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
} from 'class-validator';
import {
  StatusCategoria,
  StatusEquipamento,
  TipoMovimentacaoEstoque,
} from '../../generated/prisma/enums';

export const maxStock = 2147483647;
const maxCents = 999999999999;
const supplied = (_object: unknown, value: unknown) => value !== undefined;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

class PageDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Math.floor(maxStock / 30))
  page = 1;
}

export class CatalogFilters extends PageDto {
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  search = '';

  @IsIn(['all', 'active', 'inactive'])
  status: 'all' | 'active' | 'inactive' = 'all';
}

export class CategoriesQuery extends CatalogFilters {
  @Type(() => Number)
  @IsIn([4, 6, 15, 30])
  pageSize = 6;
}

export class EquipmentQuery extends CatalogFilters {
  @Type(() => Number)
  @IsIn([8, 15, 30])
  pageSize = 8;

  @ValidateIf(supplied)
  @IsUUID()
  categoryId?: string;
}

export class HistoryQuery extends PageDto {
  @Type(() => Number)
  @IsIn([10, 20, 30])
  pageSize = 10;
}

export class UpdateCategory {
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  description?: string | null;
}

export class CreateCategory extends UpdateCategory {
  @ValidateIf(() => true)
  declare name: string;
}

export class CategoryStatusDto {
  @IsIn(Object.values(StatusCategoria))
  status!: StatusCategoria;
}

export class UpdateEquipment {
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  characteristics?: string;

  @ValidateIf(supplied)
  @IsUUID()
  categoryId?: string;

  @ValidateIf(supplied)
  @IsInt()
  @Min(0)
  @Max(maxCents)
  dailyRateCents?: number;
}

export class CreateEquipment extends UpdateEquipment {
  @ValidateIf(() => true)
  declare name: string;
  @ValidateIf(() => true)
  declare characteristics: string;
  @ValidateIf(() => true)
  declare categoryId: string;
  @ValidateIf(() => true)
  declare dailyRateCents: number;

  @IsInt()
  @Min(0)
  @Max(maxStock)
  initialQuantity!: number;
}

export class EquipmentStatusDto {
  @IsIn(Object.values(StatusEquipamento))
  status!: StatusEquipamento;
}

export class StockMovementDto {
  @IsIn(Object.values(TipoMovimentacaoEstoque))
  type!: TipoMovimentacaoEstoque;

  @IsInt()
  @Min(-2147483648)
  @Max(maxStock)
  quantity!: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  reason!: string;
}
