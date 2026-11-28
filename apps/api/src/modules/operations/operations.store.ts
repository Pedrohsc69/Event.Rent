import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { Role, type AuthContext } from '../../common/types/auth-context';
import type { OperationsQuery } from './operations.dto';
export type Tx = Prisma.TransactionClient;
export const repeatableRead = {
  isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
};
export const cents = (value: Prisma.Decimal) => value.mul(100).toNumber();
export const money = (value: number) => new Prisma.Decimal(value).div(100);
export function operationTotals(
  originalCents: number,
  charges: { status: string; valueCents: number }[],
) {
  const active = charges.reduce(
    (sum, charge) =>
      charge.status === 'ATIVA' ? sum + BigInt(charge.valueCents) : sum,
    0n,
  );
  return { active, total: BigInt(originalCents) + active };
}
export function conflict(code: string): never {
  throw new ConflictException(code);
}
export function found<T>(value: T | null | undefined): T {
  if (!value) throw new NotFoundException();
  return value;
}
export function requireAdministrator(actor: AuthContext) {
  if (actor.role !== Role.Administrator) throw new ForbiddenException();
}
export function canPerformWriteOff(actor: AuthContext) {
  return actor.role === Role.Administrator || actor.role === Role.Employee;
}
export function requireWriteOffAccess(actor: AuthContext) {
  if (!canPerformWriteOff(actor)) throw new ForbiddenException();
}
export async function lockReservation(tx: Tx, empresaId: string, id: string) {
  const [row] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM reservas WHERE empresa_id=${empresaId}::uuid AND id=${id}::uuid FOR UPDATE
  `;
  return found(row);
}
export async function lockIncident(tx: Tx, empresaId: string, id: string) {
  const source = found(
    await tx.ocorrencia.findUnique({
      where: { empresaId, id },
      select: { reservaId: true },
    }),
  );
  await lockReservation(tx, empresaId, source.reservaId);
  return found(await tx.ocorrencia.findUnique({ where: { empresaId, id } }));
}
export function confirmed(row: { confirmadoEm: Date | null; status: string }) {
  if (!row.confirmadoEm || row.status === 'DESCARTADA')
    conflict('incident-not-confirmed');
}
export async function mutate<T>(
  db: PrismaService,
  operation: (tx: Tx) => Promise<T>,
) {
  try {
    return await db.$transaction(operation, {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2034', 'P2028'].includes(error.code)
    )
      throw new ConflictException('operational-concurrent-change');
    throw error;
  }
}
export function dates(query: OperationsQuery) {
  const start = query.start ? new Date(query.start) : undefined;
  const end = query.end ? new Date(query.end) : undefined;
  if (start && end && start >= end)
    throw new BadRequestException('operational-invalid-period');
  return start || end ? { gte: start, lt: end } : undefined;
}
export function page(query: OperationsQuery) {
  return { take: query.pageSize, skip: (query.page - 1) * query.pageSize };
}
