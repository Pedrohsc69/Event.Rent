import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';

export const maxQuoteCents = 999999999999;
const maxCents = BigInt(maxQuoteCents);

export const toCents = (value: Prisma.Decimal) => value.mul(100).toNumber();
export const toDecimal = (cents: number) => new Prisma.Decimal(cents).div(100);

export function rentalDays(start: Date, end: Date) {
  const duration = end.getTime() - start.getTime();
  if (!(duration > 0)) throw new BadRequestException('invalid-rental-period');
  return Math.ceil(duration / 86400000);
}

function checkedCents(value: bigint) {
  if (value < 0n || value > maxCents)
    throw new BadRequestException('quote-money-overflow');
  return Number(value);
}

export function lineTotal(quantity: number, cents: number, days: number) {
  return checkedCents(BigInt(quantity) * BigInt(cents) * BigInt(days));
}

export function quoteTotal(totals: number[]) {
  return checkedCents(totals.reduce((sum, total) => sum + BigInt(total), 0n));
}
