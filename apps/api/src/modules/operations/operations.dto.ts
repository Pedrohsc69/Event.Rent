import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { zonedTimestamp } from '../../common/rental-timestamp';
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const present = (_: unknown, value: unknown) => value !== undefined;
const kinds = ['ATRASO', 'AVARIA', 'PERDA'] as const;
export class OperationsQuery {
  @IsString() @MaxLength(150) search = '';
  @IsOptional()
  @IsIn([
    'PENDENTE',
    'EM_TRATAMENTO',
    'RESOLVIDA',
    'DESCARTADA',
    'ATIVA',
    'CANCELADA',
    'EM_ANDAMENTO',
    'CONCLUIDA',
  ])
  status?: string;
  @IsOptional() @IsIn(kinds) type?: (typeof kinds)[number];
  @IsOptional()
  @IsIn(['PRELIMINAR', 'VISTORIA', 'RECUPERACAO_COM_AVARIA'])
  origin?: 'PRELIMINAR' | 'VISTORIA' | 'RECUPERACAO_COM_AVARIA';
  @IsOptional() @IsIn(['yes', 'no']) confirmed?: 'yes' | 'no';
  @IsOptional() @IsUUID() reservationId?: string;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsUUID() equipmentId?: string;
  @IsOptional()
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true })
  start?: string;
  @IsOptional()
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true })
  end?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page = 1;
  @Type(() => Number) @IsIn([5, 6, 7, 10, 14, 20, 28]) pageSize = 7;
}
export class Description {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  description!: string;
}
export class Reason {
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(6000) reason!: string;
}
export class CreatePreliminary extends Description {
  @IsUUID() reservationId!: string;
  @IsIn(kinds) type!: (typeof kinds)[number];
  @ValidateIf(present) @IsUUID() equipmentId?: string;
  @ValidateIf(present) @IsUUID() kitId?: string;
  @ValidateIf(present) @IsInt() @Min(1) @Max(2147483647) quantity?: number;
}
export class ComplementIncident {
  @ValidateIf(present)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  note?: string;
  @ValidateIf((_: unknown, v: unknown) => v !== undefined && v !== null)
  @IsInt()
  @Min(0)
  @Max(999999999999)
  estimatedCostCents?: number | null;
}
export class CreateCharge extends Description {
  @IsInt() @Min(1) @Max(999999999999) valueCents!: number;
}
export class QuantityReason extends Reason {
  @IsInt() @Min(1) @Max(2147483647) quantity!: number;
}
export class RecoverLoss extends QuantityReason {
  @IsBoolean() damaged!: boolean;
  @ValidateIf(
    (obj: RecoverLoss) => obj.damaged || obj.damageDescription !== undefined,
  )
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  damageDescription?: string;
}
export class MaintenanceUpdate {
  @ValidateIf(present)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  description?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(6000) notes?:
    string | null;
}
export class CreateMaintenance extends Description {
  @IsUUID() equipmentId!: string;
  @ValidateIf(present) @IsUUID() incidentId?: string;
  @IsInt() @Min(1) @Max(2147483647) quantity!: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(6000) notes?:
    string | null;
}
export class CompleteMaintenance {
  @IsInt() @Min(0) @Max(2147483647) recovered!: number;
  @IsInt() @Min(0) @Max(2147483647) unrecoverable!: number;
  @IsInt() @Min(0) @Max(999999999999) costCents!: number;
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  effectiveAt!: string;
}
export class ReconciliationDecision {
  @IsUUID() incidentId!: string;
  @IsIn(['confirm', 'discard']) decision!: 'confirm' | 'discard';
  @ValidateIf(
    (obj: ReconciliationDecision) =>
      obj.decision === 'discard' || obj.reason !== undefined,
  )
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  reason?: string;
}
