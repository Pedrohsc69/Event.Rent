import { Type } from 'class-transformer';
import { BadRequestException } from '@nestjs/common';
import {
  IsISO8601,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { zonedTimestamp } from '../../common/rental-timestamp';

export const reservationStatuses = {
  reserved: 'CONFIRMADA',
  rented: 'EM_ANDAMENTO',
  returned: 'FINALIZADA',
  cancelled: 'CANCELADA',
} as const;

export class ReservationQuery {
  @IsString()
  @MaxLength(150)
  search = '';
  @IsIn(['all', ...Object.keys(reservationStatuses)])
  status: 'all' | keyof typeof reservationStatuses = 'all';
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;
  @Type(() => Number)
  @IsIn([7, 14, 28])
  pageSize = 7;
  @IsOptional()
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  start?: string;
  @IsOptional()
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  end?: string;
}
export class UpdateReservationDto {
  @IsString()
  notes!: string;
}
export class EquipmentAvailabilityQuery {
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  start!: string;
  @Matches(zonedTimestamp)
  @IsISO8601({ strict: true, strictSeparator: true })
  end!: string;
}
export function requireEmptyReservationCommand(body: unknown) {
  if (body === undefined) return;
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length
  )
    throw new BadRequestException('invalid-reservation-command');
}
