import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { StatusCliente } from '../../generated/prisma/enums';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const trimContact = (input: { value: unknown }) => {
  const value = trim(input);
  return value === '' ? null : value;
};

const kinds = ['individual', 'company'] as const;
export type ClientKind = (typeof kinds)[number];

class ClientContactDto {
  @Transform(trimContact)
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @Transform(trimContact)
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;
}

export class CreateClientDto extends ClientContactDto {
  @IsIn(kinds)
  kind!: ClientKind;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  document!: string;
}

const supplied = (_object: unknown, value: unknown) => value !== undefined;

export class UpdateClientDto extends ClientContactDto {
  @ValidateIf(supplied)
  @IsIn(kinds)
  kind?: ClientKind;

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
  @MaxLength(32)
  document?: string;
}

export class ListClientsDto {
  @Transform(trim)
  @IsString()
  @MaxLength(254)
  search = '';

  @IsIn(['all', 'active', 'inactive'])
  status: 'all' | 'active' | 'inactive' = 'all';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Math.floor(2147483647 / 30))
  page = 1;

  @Type(() => Number)
  @IsInt()
  @IsIn([7, 15, 30])
  pageSize = 7;

  @ValidateIf(supplied)
  @IsIn(['asc', 'desc'])
  nameOrder?: 'asc' | 'desc';
}

export class ChangeClientStatusDto {
  @IsIn(Object.values(StatusCliente))
  status!: StatusCliente;
}
