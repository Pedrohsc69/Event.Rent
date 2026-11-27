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
  TipoMovimentacaoEstoque,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { databaseClock } from '../../prisma/database-clock';
import { ReservationConflict } from '../../common/filters/reservation-conflict.exception';
import {
  displayQuantity,
  equipmentAvailability,
  equipmentOperatingState,
  equipmentOperatingSummary,
  equipmentPeaks,
  nonRentalBlocks,
  readEquipment,
} from '../reservations/availability';
import {
  maxStock,
  type CreateEquipment,
  type EquipmentQuery,
  type HistoryQuery,
  type StockMovementDto,
  type UpdateEquipment,
} from './inventory.dto';
import {
  canManageInventory,
  inventoryWriteFailure,
  literalSearch,
  requireActiveCategory,
  requireInventoryAdministrator,
} from './inventory-policy';

const select = {
  id: true,
  nome: true,
  categoriaId: true,
  descricao: true,
  quantidadeTotal: true,
  valorDiaria: true,
  status: true,
  criadoEm: true,
  atualizadoEm: true,
  categoria: { select: { nome: true } },
} satisfies Prisma.EquipamentoSelect;

function record(
  row: Prisma.EquipamentoGetPayload<{ select: typeof select }>,
  manage: boolean,
) {
  const active = row.status === StatusEquipamento.ATIVO;
  return {
    id: row.id,
    name: row.nome,
    categoryId: row.categoriaId,
    categoryName: row.categoria.nome,
    quantityTotal: row.quantidadeTotal,
    dailyRateCents: row.valorDiaria.mul(100).toNumber(),
    registrationStatus: active ? 'active' : 'inactive',
    actions: {
      view: true,
      edit: manage,
      deactivate: manage && active,
      activate: manage && !active,
      stock: true,
    },
  };
}

function decimalCents(cents: number) {
  return new Prisma.Decimal(cents.toString()).div(100);
}

async function lockEquipment(
  tx: Prisma.TransactionClient,
  where: { id: string; empresaId: string },
) {
  const [row] = await tx.$queryRaw<
    {
      id: string;
      categoryId: string;
      status: StatusEquipamento;
      stock: number;
    }[]
  >`
    SELECT id, categoria_id AS "categoryId", status, quantidade_total AS stock FROM equipamentos
    WHERE empresa_id = ${where.empresaId}::uuid AND id = ${where.id}::uuid FOR UPDATE
  `;
  if (!row) throw new NotFoundException();
  return row;
}

function appendMovement(
  tx: Prisma.TransactionClient,
  actor: AuthContext,
  equipmentId: string,
  input: StockMovementDto,
  effectiveAt: Date,
) {
  return tx.movimentacaoEstoque.create({
    data: {
      empresaId: actor.companyId,
      equipamentoId: equipmentId,
      registradoPorId: actor.userId,
      tipo: input.type,
      quantidade: input.quantity,
      motivo: input.reason,
      criadoEm: effectiveAt,
    },
    select: { id: true },
  });
}

@Injectable()
export class EquipmentService {
  constructor(private readonly prisma: PrismaService) {}

  list(actor: AuthContext, query: EquipmentQuery) {
    const scope = { empresaId: actor.companyId };
    const search = literalSearch(query.search);
    const where: Prisma.EquipamentoWhereInput = {
      ...scope,
      categoriaId: query.categoryId,
      ...(search && {
        OR: [
          { nome: { contains: search, mode: 'insensitive' } },
          { categoria: { nome: { contains: search, mode: 'insensitive' } } },
        ],
      }),
      ...(query.status !== 'all' && {
        status:
          query.status === 'active'
            ? StatusEquipamento.ATIVO
            : StatusEquipamento.INATIVO,
      }),
    };
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.equipamento.findMany({
          where,
          select,
          take: query.pageSize,
          skip: (query.page - 1) * query.pageSize,
          orderBy: [{ nome: 'asc' }, { id: 'asc' }],
        });
        const filteredTotal = await tx.equipamento.count({ where });
        const total = await tx.equipamento.count({ where: scope });
        const active = await tx.equipamento.count({
          where: { ...scope, status: StatusEquipamento.ATIVO },
        });
        const manage = canManageInventory(actor);
        return {
          status: 'ready',
          equipment: rows.map((row) => record(row, manage)),
          filteredTotal,
          canCreate: manage,
          counts: { total, active, inactive: total - active },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async detail(actor: AuthContext, id: string) {
    const row = await this.prisma.equipamento.findUnique({
      where: { id, empresaId: actor.companyId },
      select,
    });
    if (!row) throw new NotFoundException();
    const manage = canManageInventory(actor);
    const equipment = record(row, manage);
    return {
      status: 'ready',
      equipment,
      characteristics: row.descricao,
      createdAt: row.criadoEm,
      updatedAt: row.atualizadoEm,
      editableFields: manage
        ? {
            name: row.nome,
            characteristics: row.descricao,
            categoryId: row.categoriaId,
            dailyRateCents: equipment.dailyRateCents,
          }
        : undefined,
    };
  }

  create(actor: AuthContext, input: CreateEquipment) {
    requireInventoryAdministrator(actor);
    if (
      !input.name ||
      !input.characteristics ||
      !input.categoryId ||
      input.dailyRateCents === undefined
    )
      throw new BadRequestException();
    return this.prisma
      .$transaction(
        async (tx) => {
          await requireActiveCategory(tx, actor.companyId, input.categoryId);
          const createdAt = await databaseClock(tx);
          const created = await tx.equipamento.create({
            data: {
              empresaId: actor.companyId,
              categoriaId: input.categoryId,
              nome: input.name,
              descricao: input.characteristics,
              quantidadeTotal: input.initialQuantity,
              criadoEm: createdAt,
              valorDiaria: decimalCents(input.dailyRateCents),
            },
            select: { id: true },
          });
          if (input.initialQuantity > 0) {
            const at = await databaseClock(tx);
            await appendMovement(
              tx,
              actor,
              created.id,
              {
                type: TipoMovimentacaoEstoque.ENTRADA,
                quantity: input.initialQuantity,
                reason: 'Estoque inicial',
              },
              at,
            );
          }
          return created;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      )
      .catch(inventoryWriteFailure);
  }

  update(actor: AuthContext, id: string, input: UpdateEquipment) {
    requireInventoryAdministrator(actor);
    const { name, characteristics, categoryId, dailyRateCents } = input;
    if (
      [name, characteristics, categoryId, dailyRateCents].every(
        (x) => x === undefined,
      )
    )
      throw new BadRequestException();
    const where = { id, empresaId: actor.companyId };
    return this.prisma
      .$transaction(
        async (tx) => {
          const prior = await lockEquipment(tx, where);
          if (categoryId && categoryId !== prior.categoryId)
            await requireActiveCategory(tx, actor.companyId, categoryId);
          await tx.equipamento.update({
            where,
            data: {
              nome: name,
              descricao: characteristics,
              categoriaId: categoryId,
              valorDiaria:
                dailyRateCents === undefined
                  ? undefined
                  : decimalCents(dailyRateCents),
            },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      )
      .catch(inventoryWriteFailure);
  }

  changeStatus(actor: AuthContext, id: string, status: StatusEquipamento) {
    requireInventoryAdministrator(actor);
    const where = { id, empresaId: actor.companyId };
    return this.prisma
      .$transaction(
        async (tx) => {
          const prior = await lockEquipment(tx, where);
          if (prior.status === status) return;
          if (status === StatusEquipamento.ATIVO)
            await requireActiveCategory(tx, actor.companyId, prior.categoryId);
          if (
            status === StatusEquipamento.INATIVO &&
            (await tx.itemKit.findFirst({
              where: {
                empresaId: actor.companyId,
                equipamentoId: id,
                kit: { status: 'ATIVO' },
              },
              select: { id: true },
            }))
          )
            throw new ConflictException('equipment-in-active-kit');
          if (status === StatusEquipamento.INATIVO) {
            const state = (
              await equipmentOperatingState(
                tx,
                actor.companyId,
                [prior.id],
                new Date(),
              )
            ).get(prior.id);
            if (nonRentalBlocks(state) > 0n)
              throw new ConflictException('equipment-incident-pending');
          }
          if (
            status === StatusEquipamento.INATIVO &&
            ((
              await equipmentPeaks(tx, actor.companyId, [prior.id], new Date())
            ).get(prior.id) ?? 0n) > 0n
          )
            throw new ConflictException('equipment-in-active-reservation');
          await tx.equipamento.update({
            where,
            data: { status },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      )
      .catch(inventoryWriteFailure);
  }

  history(actor: AuthContext, id: string, query: HistoryQuery) {
    const where = { empresaId: actor.companyId, equipamentoId: id };
    return this.prisma.$transaction(
      async (tx) => {
        const equipment = await tx.equipamento.findUnique({
          where: { id, empresaId: actor.companyId },
          select: { quantidadeTotal: true, id: true, status: true },
        });
        if (!equipment) throw new NotFoundException();
        const rows = await tx.movimentacaoEstoque.findMany({
          where,
          take: query.pageSize,
          skip: (query.page - 1) * query.pageSize,
          orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            tipo: true,
            quantidade: true,
            motivo: true,
            criadoEm: true,
            registradoPor: { select: { nome: true } },
            ocorrenciaId: true,
            regularizacao: { select: { manutencaoId: true } },
          },
        });
        const filteredTotal = await tx.movimentacaoEstoque.count({ where });
        const state = (
          await equipmentOperatingState(
            tx,
            actor.companyId,
            [equipment.id],
            new Date(),
          )
        ).get(equipment.id);
        return {
          status: 'ready',
          quantityTotal: equipment.quantidadeTotal,
          ...equipmentOperatingSummary(
            equipment.quantidadeTotal,
            equipment.status === 'ATIVO',
            state,
          ),
          canMove: canManageInventory(actor),
          filteredTotal,
          movements: rows.map((row) => ({
            id: row.id,
            type: row.tipo,
            quantity: row.quantidade,
            reason: row.motivo,
            createdAt: row.criadoEm,
            registeredBy: row.registradoPor.nome,
            incidentId: row.ocorrenciaId,
            maintenanceId: row.regularizacao?.manutencaoId,
          })),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  move(actor: AuthContext, id: string, input: StockMovementDto) {
    requireInventoryAdministrator(actor);
    if (
      !input.quantity ||
      (input.type !== TipoMovimentacaoEstoque.AJUSTE && input.quantity < 0)
    )
      throw new BadRequestException('invalid-movement-quantity');
    const delta =
      input.type === TipoMovimentacaoEstoque.BAIXA
        ? -input.quantity
        : input.quantity;
    const scope = { id, empresaId: actor.companyId };
    return this.prisma
      .$transaction(
        async (tx) => {
          const prior = await lockEquipment(tx, scope);
          const remaining = prior.stock + delta;
          if (remaining < 0) throw new ConflictException('insufficient-stock');
          if (remaining > maxStock) throw new ConflictException('stock-limit');
          if (delta < 0) {
            const now = new Date();
            const state = (
              await equipmentOperatingState(
                tx,
                actor.companyId,
                [prior.id],
                now,
              )
            ).get(prior.id);
            if (nonRentalBlocks(state) > 0n)
              throw new ConflictException('equipment-incident-pending');
            const peak =
              (await equipmentPeaks(tx, actor.companyId, [prior.id], now)).get(
                prior.id,
              ) ?? 0n;
            if (BigInt(remaining) < peak)
              throw new ReservationConflict(
                'stock-reduction-conflicts-with-reservations',
                {
                  physicalStock: prior.stock,
                  resultingStock: remaining,
                  peakCommitted: displayQuantity(peak),
                  maximumReduction:
                    peak > BigInt(prior.stock) ? 0 : prior.stock - Number(peak),
                },
              );
          }
          await tx.equipamento.update({
            where: scope,
            data: { quantidadeTotal: remaining },
            select: { id: true },
          });
          return appendMovement(tx, actor, id, input, await databaseClock(tx));
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      )
      .catch(inventoryWriteFailure);
  }

  availability(actor: AuthContext, id: string, start: Date, end: Date) {
    if (start < new Date() || !(end > start))
      throw new BadRequestException('invalid-availability-period');
    return this.prisma.$transaction(
      async (tx) => {
        const [equipment] = await readEquipment(tx, actor.companyId, [
          id.toLowerCase(),
        ]);
        const peaks = await equipmentPeaks(
          tx,
          actor.companyId,
          [equipment.id],
          start,
          end,
        );
        const availability = equipmentAvailability(
          equipment,
          peaks.get(equipment.id) ?? 0n,
        );
        const active = equipment.status === 'ATIVO';
        const immediate = (
          await equipmentOperatingState(
            tx,
            actor.companyId,
            [equipment.id],
            new Date(),
          )
        ).get(equipment.id);
        return {
          status: 'ready',
          ...availability,
          availableQuantity: active ? availability.availableQuantity : 0,
          active,
          ...equipmentOperatingSummary(equipment.stock, active, immediate),
          startAt: start,
          endAt: end,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
