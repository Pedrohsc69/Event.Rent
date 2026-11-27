import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import {
  Prisma,
  StatusCategoria,
  StatusEquipamento,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CategoriesQuery,
  CreateCategory,
  UpdateCategory,
} from './inventory.dto';
import {
  canManageInventory,
  inventoryWriteFailure,
  literalSearch,
  lockCategory,
  requireInventoryAdministrator,
} from './inventory-policy';

const select = {
  id: true,
  nome: true,
  descricao: true,
  status: true,
} satisfies Prisma.CategoriaSelect;

function record(
  row: Prisma.CategoriaGetPayload<{ select: typeof select }>,
  manage: boolean,
) {
  const active = row.status === StatusCategoria.ATIVA;
  return {
    id: row.id,
    name: row.nome,
    description: row.descricao ?? undefined,
    status: active ? 'active' : 'inactive',
    actions: {
      view: true,
      edit: manage,
      deactivate: manage && active,
      activate: manage && !active,
    },
  };
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list(actor: AuthContext, query: CategoriesQuery) {
    const scope = { empresaId: actor.companyId };
    const search = literalSearch(query.search);
    const where: Prisma.CategoriaWhereInput = {
      ...scope,
      ...(search && {
        OR: [
          { nome: { contains: search, mode: 'insensitive' } },
          { descricao: { contains: search, mode: 'insensitive' } },
        ],
      }),
      ...(query.status !== 'all' && {
        status:
          query.status === 'active'
            ? StatusCategoria.ATIVA
            : StatusCategoria.INATIVA,
      }),
    };
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.categoria.findMany({
          where,
          select,
          take: query.pageSize,
          skip: (query.page - 1) * query.pageSize,
          orderBy: [{ nome: 'asc' }, { id: 'asc' }],
        });
        const filteredTotal = await tx.categoria.count({ where });
        const total = await tx.categoria.count({ where: scope });
        const active = await tx.categoria.count({
          where: { ...scope, status: StatusCategoria.ATIVA },
        });
        const manage = canManageInventory(actor);
        return {
          status: 'ready',
          records: rows.map((row) => record(row, manage)),
          filteredTotal,
          counts: { total, active, inactive: total - active },
          canCreate: manage,
          hasDescriptionField: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async options(actor: AuthContext) {
    const options = await this.prisma.categoria.findMany({
      where: { empresaId: actor.companyId },
      select: { id: true, nome: true, status: true },
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
    });
    return {
      status: 'ready',
      categories: options.map(({ id, nome, status }) => ({
        id,
        name: nome,
        active: status === StatusCategoria.ATIVA,
      })),
    };
  }

  async detail(actor: AuthContext, id: string) {
    const row = await this.prisma.categoria.findUnique({
      where: { id, empresaId: actor.companyId },
      select: { ...select, _count: { select: { equipamentos: true } } },
    });
    if (!row) throw new NotFoundException();
    const manage = canManageInventory(actor);
    return {
      status: 'ready',
      record: record(row, manage),
      equipmentCount: row._count.equipamentos,
      editableFields: manage
        ? { name: row.nome, description: row.descricao ?? '' }
        : undefined,
    };
  }

  create(actor: AuthContext, input: CreateCategory) {
    requireInventoryAdministrator(actor);
    return this.prisma.categoria.create({
      data: {
        empresaId: actor.companyId,
        nome: input.name,
        descricao: input.description || null,
      },
      select: { id: true },
    });
  }

  update(actor: AuthContext, id: string, input: UpdateCategory) {
    requireInventoryAdministrator(actor);
    if (input.name === undefined && input.description === undefined)
      throw new BadRequestException();
    return this.prisma.categoria
      .update({
        where: { id, empresaId: actor.companyId },
        data: {
          nome: input.name,
          descricao: input.description === '' ? null : input.description,
        },
        select: { id: true },
      })
      .catch(inventoryWriteFailure);
  }

  changeStatus(actor: AuthContext, id: string, status: StatusCategoria) {
    requireInventoryAdministrator(actor);
    return this.prisma
      .$transaction(
        async (tx) => {
          const previous = await lockCategory(tx, actor.companyId, id);
          if (previous === status) return;
          if (
            status === StatusCategoria.INATIVA &&
            (await tx.equipamento.findFirst({
              where: {
                empresaId: actor.companyId,
                categoriaId: id,
                status: StatusEquipamento.ATIVO,
              },
              select: { id: true },
            }))
          )
            throw new ConflictException('category-has-active-equipment');
          await tx.categoria.update({
            where: { id, empresaId: actor.companyId },
            data: { status },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      )
      .catch(inventoryWriteFailure);
  }
}
