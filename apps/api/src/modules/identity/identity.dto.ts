import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateBy,
  ValidateIf,
} from 'class-validator';
import { StatusUsuario } from '../../generated/prisma/enums';
import { isValidCnpj } from './cnpj';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

class EmailDto {
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class RegisterDto extends EmailDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  companyName!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @ValidateBy({
    name: 'cnpj',
    validator: {
      validate: isValidCnpj,
      defaultMessage: () => 'Informe um CNPJ válido.',
    },
  })
  cnpj!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  administratorName!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}

export class LoginDto extends EmailDto {
  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

export class CreateEmployeeDto extends EmailDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @IsString()
  @MinLength(8)
  temporaryPassword!: string;
}

export class UpdateEmployeeDto {
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email?: string;
}

export class ChangeEmployeeStatusDto {
  @IsIn(Object.values(StatusUsuario))
  status!: StatusUsuario;
}

const employeePageSizes = [6, 15, 30] as const;

export class ListEmployeesDto {
  @Transform(trim)
  @IsString()
  search = '';

  @IsIn(['all', 'active', 'inactive'])
  status: 'all' | 'active' | 'inactive' = 'all';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Math.floor(2147483647 / Math.max(...employeePageSizes)))
  page = 1;

  @Type(() => Number)
  @IsInt()
  @IsIn(employeePageSizes)
  pageSize = 6;
}
