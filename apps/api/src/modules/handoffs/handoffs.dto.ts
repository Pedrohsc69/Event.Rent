import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsISO8601,
  IsIn,
  IsInt,
  IsNotEmpty,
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
import { ReconciliationDecision } from '../operations/operations.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const present = (_obj: unknown, value: unknown) => value !== undefined;
export class HandoffQuery {
  @IsString() @MaxLength(150) search = '';
  @IsIn(['all', 'completed', 'pending', 'overdue', 'returned', 'awaiting'])
  status = 'all';
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page = 1;
  @Type(() => Number) @IsIn([7, 14, 28]) pageSize = 7;
  @IsOptional()
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true })
  start?: string;
  @IsOptional()
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true })
  end?: string;
}
export class HandoffUpdate {
  @ValidateIf(present)
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  effectiveAt?: string;
  @IsOptional() @Transform(trim) @IsString() notes?: string | null;
}
export class UpdateDeliveryDto extends HandoffUpdate {
  @ValidateIf(present)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  receivedBy?: string;
}
export class DeliveryLineDto {
  @IsUUID() itemId!: string;
  @IsInt() @Min(1) @Max(2147483647) quantity!: number;
}
export class ReturnLineDto {
  @IsUUID() equipmentId!: string;
  @IsInt() @Min(0) @Max(2147483647) returned!: number;
  @IsInt() @Min(0) @Max(2147483647) damaged!: number;
  @IsInt() @Min(0) @Max(2147483647) lost!: number;
  @IsOptional() @Transform(trim) @IsString() damageDescription?: string | null;
  @IsOptional() @Transform(trim) @IsString() lossDescription?: string | null;
}
export class CreateDeliveryDto extends UpdateDeliveryDto {
  @IsUUID() reservationId!: string;
  @ValidateIf(() => true) declare effectiveAt: string;
  @ValidateIf(() => true) declare receivedBy: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: DeliveryLineDto | null) =>
    typeof item?.itemId === 'string' ? item.itemId.toLowerCase() : undefined,
  )
  @Type(() => DeliveryLineDto)
  @ValidateNested({ each: true })
  items!: DeliveryLineDto[];
}
export class CreateReturnDto extends HandoffUpdate {
  @IsUUID() reservationId!: string;
  @ValidateIf(() => true) declare effectiveAt: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: ReturnLineDto | null) =>
    typeof item?.equipmentId === 'string'
      ? item.equipmentId.toLowerCase()
      : undefined,
  )
  @Type(() => ReturnLineDto)
  @ValidateNested({ each: true })
  items!: ReturnLineDto[];
  @ValidateIf(present)
  @IsArray()
  @ArrayUnique((item: ReconciliationDecision | null) =>
    typeof item?.incidentId === 'string'
      ? item.incidentId.toLowerCase()
      : undefined,
  )
  @Type(() => ReconciliationDecision)
  @ValidateNested({ each: true })
  reconciliation?: ReconciliationDecision[];
}
