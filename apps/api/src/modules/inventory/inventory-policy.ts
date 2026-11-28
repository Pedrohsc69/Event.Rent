import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role, type AuthContext } from '../../common/types/auth-context';
import { Prisma, StatusCategoria } from '../../generated/prisma/client';

export const canManageInventory = (actor: AuthContext) =>
  actor.role === Role.Administrator || actor.role === Role.Employee;

export function requireInventoryAccess(actor: AuthContext) {
  if (!canManageInventory(actor)) throw new ForbiddenException();
}

export async function lockCategory(
  tx: Prisma.TransactionClient,
  companyId: string,
  id: string,
) {
  const [row] = await tx.$queryRaw<{ status: StatusCategoria }[]>`
    SELECT status FROM categorias WHERE empresa_id = ${companyId}::uuid AND id = ${id}::uuid FOR UPDATE
  `;
  if (!row) throw new NotFoundException();
  return row.status;
}

export async function requireActiveCategory(
  tx: Prisma.TransactionClient,
  companyId: string,
  id: string,
) {
  if ((await lockCategory(tx, companyId, id)) !== StatusCategoria.ATIVA) {
    throw new ConflictException('category-inactive');
  }
}

export function inventoryWriteFailure(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') throw new NotFoundException();
    if (error.code === 'P2034')
      throw new ConflictException('inventory-changed');
  }
  throw error;
}

export const literalSearch = (value: string) =>
  value.replace(/[\\%_]/g, '\\$&');
