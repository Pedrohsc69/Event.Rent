import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import {
  Prisma,
  StatusEquipamento,
  StatusKit,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  inventoryWriteFailure,
  literalSearch,
} from '../inventory/inventory-policy';
import type {
  CreateKitDto,
  KitComponentDto,
  KitsQuery,
  UpdateKitDto,
} from './kits.dto';

const equipmentFields = {
  id: true,
  nome: true,
  status: true,
  quantidadeTotal: true,
  valorDiaria: true,
} satisfies Prisma.EquipamentoSelect;
const select = {
  id: true,
  nome: true,
  descricao: true,
  status: true,
  valorDiaria: true,
  criadoEm: true,
  atualizadoEm: true,
  itens: {
    select: {
      equipamentoId: true,
      quantidade: true,
      equipamento: { select: equipmentFields },
    },
    orderBy: { equipamentoId: 'asc' },
  },
} satisfies Prisma.KitSelect;

function equipmentOption(
  row: Prisma.EquipamentoGetPayload<{ select: typeof equipmentFields }>,
) {
  return {
    id: row.id,
    name: row.nome,
    active: row.status === StatusEquipamento.ATIVO,
    quantityTotal: row.quantidadeTotal,
    dailyRateCents: row.valorDiaria.mul(100).toNumber(),
  };
}

function kitRow(row: Prisma.KitGetPayload<{ select: typeof select }>) {
  const active = row.status === StatusKit.ATIVO;
  return {
    id: row.id,
    name: row.nome,
    description: row.descricao ?? undefined,
    dailyRateCents: row.valorDiaria.mul(100).toNumber(),
    compositionSummary: row.itens
      .map((item) => `${item.quantidade} × ${item.equipamento.nome}`)
      .join(', '),
    status: active ? 'active' : 'inactive',
    actions: { view: true, edit: true, deactivate: active, activate: !active },
  };
}

async function lockKit(
  tx: Prisma.TransactionClient,
  where: { empresaId: string; id: string },
) {
  const [kit] = await tx.$queryRaw<{ status: StatusKit }[]>`
    SELECT status FROM kits WHERE empresa_id = ${where.empresaId}::uuid AND id = ${where.id}::uuid FOR UPDATE
  `;
  if (!kit) throw new NotFoundException();
  return kit;
}

async function validateComponents(
  tx: Prisma.TransactionClient,
  companyId: string,
  ids: string[],
  allowedInactive = new Set<string>(),
) {
  if (!ids.length || new Set(ids).size !== ids.length)
    throw new BadRequestException('invalid-kit-composition');
  // The status mutation in Inventory locks these same rows before checking active links.
  const rows = await tx.$queryRaw<{ id: string; status: StatusEquipamento }[]>`
    SELECT id, status FROM equipamentos
    WHERE empresa_id = ${companyId}::uuid AND id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
    ORDER BY id FOR UPDATE
  `;
  if (rows.length !== ids.length) throw new NotFoundException();
  if (
    rows.some(
      (row) =>
        row.status !== StatusEquipamento.ATIVO && !allowedInactive.has(row.id),
    )
  )
    throw new ConflictException('kit-inactive-equipment');
}

function decimal(cents: number) {
  return new Prisma.Decimal(cents.toString()).div(100);
}

const readCommitted = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
} as const;

@Injectable()
export class KitsService {
  constructor(private readonly prisma: PrismaService) {}

  list(actor: AuthContext, query: KitsQuery) {
    const scope = { empresaId: actor.companyId };
    const search = literalSearch(query.search);
    const where: Prisma.KitWhereInput = {
      ...scope,
      ...(search && {
        OR: [
          { nome: { contains: search, mode: 'insensitive' } },
          { descricao: { contains: search, mode: 'insensitive' } },
        ],
      }),
      ...(query.status !== 'all' && {
        status: query.status === 'active' ? StatusKit.ATIVO : StatusKit.INATIVO,
      }),
    };
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.kit.findMany({
          where,
          select,
          take: query.pageSize,
          skip: (query.page - 1) * query.pageSize,
          orderBy: [{ nome: 'asc' }, { id: 'asc' }],
        });
        const filteredTotal = await tx.kit.count({ where });
        const total = await tx.kit.count({ where: scope });
        const active = await tx.kit.count({
          where: { ...scope, status: StatusKit.ATIVO },
        });
        return {
          status: 'ready',
          records: rows.map(kitRow),
          filteredTotal,
          counts: { total, active, inactive: total - active },
          canCreate: true,
          hasDescriptionField: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async options(actor: AuthContext) {
    const rows = await this.prisma.equipamento.findMany({
      where: { empresaId: actor.companyId, status: StatusEquipamento.ATIVO },
      select: equipmentFields,
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
    });
    return { status: 'ready', equipment: rows.map(equipmentOption) };
  }

  async detail(actor: AuthContext, id: string) {
    const row = await this.prisma.kit.findUnique({
      where: { id, empresaId: actor.companyId },
      select,
    });
    if (!row) throw new NotFoundException();
    const composition = row.itens.map((item) => {
      const option = equipmentOption(item.equipamento);
      return {
        equipmentId: item.equipamentoId,
        name: option.name,
        active: option.active,
        quantityTotal: option.quantityTotal,
        dailyRateCents: option.dailyRateCents,
        quantity: item.quantidade,
      };
    });
    const record = kitRow(row);
    return {
      status: 'ready',
      record,
      composition,
      createdAt: row.criadoEm,
      updatedAt: row.atualizadoEm,
      editableFields: {
        name: row.nome,
        description: row.descricao ?? '',
        dailyRateCents: record.dailyRateCents,
        items: composition,
      },
    };
  }

  create(actor: AuthContext, input: CreateKitDto) {
    return this.prisma
      .$transaction(async (tx) => {
        await validateComponents(
          tx,
          actor.companyId,
          input.items.map((item) => item.equipmentId),
        );
        const kit = await tx.kit.create({
          data: {
            empresaId: actor.companyId,
            nome: input.name,
            descricao: input.description || null,
            valorDiaria: decimal(input.dailyRateCents),
          },
          select: { id: true },
        });
        await this.addItems(tx, actor.companyId, kit.id, input.items);
        return kit;
      }, readCommitted)
      .catch(inventoryWriteFailure);
  }

  update(actor: AuthContext, id: string, input: UpdateKitDto) {
    const { name, description, dailyRateCents, items } = input;
    if (
      [name, description, dailyRateCents, items].every((x) => x === undefined)
    )
      throw new BadRequestException();
    const where = { id, empresaId: actor.companyId };
    return this.prisma
      .$transaction(async (tx) => {
        const kit = await lockKit(tx, where);
        if (items) {
          const scope = { kitId: id, empresaId: actor.companyId };
          const previous = await tx.itemKit.findMany({
            where: scope,
            select: { id: true, equipamentoId: true, quantidade: true },
          });
          const previousByEquipment = new Map(
            previous.map((row) => [row.equipamentoId, row]),
          );
          const wanted = new Set(items.map((item) => item.equipmentId));
          await validateComponents(
            tx,
            actor.companyId,
            [...wanted],
            kit.status === StatusKit.INATIVO
              ? new Set(previousByEquipment.keys())
              : undefined,
          );
          if (wanted.size !== items.length)
            throw new BadRequestException('invalid-kit-composition');
          const removals = previous
            .filter((row) => !wanted.has(row.equipamentoId))
            .map((row) => row.id);
          if (removals.length)
            await tx.itemKit.deleteMany({
              where: { ...scope, id: { in: removals } },
            });
          await this.addItems(
            tx,
            actor.companyId,
            id,
            items.filter((item) => !previousByEquipment.has(item.equipmentId)),
          );
          for (const item of items) {
            const old = previousByEquipment.get(item.equipmentId);
            if (old && old.quantidade !== item.quantity)
              await tx.itemKit.update({
                where: { ...scope, id: old.id },
                data: { quantidade: item.quantity },
                select: { id: true },
              });
          }
        }
        await tx.kit.update({
          where,
          data: {
            nome: name,
            descricao: description === '' ? null : description,
            valorDiaria:
              dailyRateCents === undefined
                ? undefined
                : decimal(dailyRateCents),
            atualizadoEm: new Date(),
          },
          select: { id: true },
        });
      }, readCommitted)
      .catch(inventoryWriteFailure);
  }

  changeStatus(actor: AuthContext, id: string, status: StatusKit) {
    const where = { id, empresaId: actor.companyId };
    return this.prisma
      .$transaction(async (tx) => {
        const kit = await lockKit(tx, where);
        if (kit.status === status) return;
        if (status === StatusKit.ATIVO) {
          const rows = await tx.itemKit.findMany({
            where: { kitId: id, empresaId: actor.companyId },
            select: { equipamentoId: true },
          });
          await validateComponents(
            tx,
            actor.companyId,
            rows.map((row) => row.equipamentoId),
          );
        }
        await tx.kit.update({ where, data: { status }, select: { id: true } });
      }, readCommitted)
      .catch(inventoryWriteFailure);
  }

  private async addItems(
    tx: Prisma.TransactionClient,
    empresaId: string,
    kitId: string,
    items: KitComponentDto[],
  ) {
    if (!items.length) return;
    await tx.itemKit.createMany({
      data: items.map((item) => ({
        empresaId,
        kitId,
        equipamentoId: item.equipmentId,
        quantidade: item.quantity,
      })),
    });
  }
}
