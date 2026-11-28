import { BadRequestException, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { Prisma, StatusManutencao } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { databaseClock } from '../../prisma/database-clock';
import { affectedReservations } from './affected-reservations';
import { validatePastCapacity } from '../handoffs/historical-capacity';
import { literalSearch } from '../inventory/inventory-policy';
import {
  equipmentAvailability,
  equipmentPeaks,
  readEquipment,
} from '../reservations/availability';
import type {
  CompleteMaintenance,
  CreateMaintenance,
  MaintenanceUpdate,
  OperationsQuery,
} from './operations.dto';
import {
  canPerformWriteOff,
  cents,
  conflict,
  confirmed,
  dates,
  found,
  lockIncident,
  money,
  mutate,
  page,
  repeatableRead,
} from './operations.store';
import {
  incidentBalance,
  lockMaintenance,
  updateTreatment,
} from './regularizations.service';

const scope = {
  equipamento: { select: { id: true, nome: true, quantidadeTotal: true } },
  ocorrencia: { select: { id: true, reservaId: true, tipo: true } },
  registradoPor: { select: { nome: true } },
  concluidoPor: { select: { nome: true } },
} satisfies Prisma.ManutencaoInclude;

function summary(row: Prisma.ManutencaoGetPayload<{ include: typeof scope }>) {
  return {
    id: row.id,
    equipment: row.equipamento,
    incidentId: row.ocorrenciaId,
    reservationId: row.ocorrencia?.reservaId,
    status: row.status,
    description: row.descricao,
    quantity: row.quantidade,
    startAt: row.dataInicio,
    completedAt: row.dataConclusao,
    releasedAt: row.dataLiberacao,
    recovered: row.quantidadeRecuperada,
    unrecoverable: row.quantidadeIrrecuperavel,
    costCents: row.custoEfetivo ? cents(row.custoEfetivo) : null,
    registeredBy: row.registradoPor.nome,
    completedBy: row.concluidoPor?.nome,
    notes: row.observacoes,
    createdAt: row.criadoEm,
    updatedAt: row.atualizadoEm,
  };
}

@Injectable()
export class MaintenanceService {
  constructor(private readonly db: PrismaService) {}

  list(actor: AuthContext, query: OperationsQuery) {
    const empresaId = actor.companyId;
    const search = literalSearch(query.search.trim());
    const contains = { contains: search, mode: 'insensitive' as const };
    if (
      query.status &&
      !Object.values(StatusManutencao).some((status) => status === query.status)
    )
      throw new BadRequestException('operational-invalid-status');
    return this.db.$transaction(async (tx) => {
      const refs = /^[a-f0-9-]{1,36}$/i.test(search)
        ? await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM manutencoes WHERE empresa_id=${empresaId}::uuid AND (id::text LIKE ${search.toLowerCase() + '%'}
        OR ocorrencia_id::text LIKE ${search.toLowerCase() + '%'})
      `
        : [];
      const where: Prisma.ManutencaoWhereInput = {
        empresaId,
        equipamentoId: query.equipmentId,
        status: query.status as StatusManutencao | undefined,
        dataInicio: dates(query),
        ocorrencia:
          query.reservationId || query.clientId
            ? {
                reservaId: query.reservationId,
                reserva: query.clientId
                  ? { orcamento: { clienteId: query.clientId } }
                  : undefined,
              }
            : undefined,
        OR: search
          ? [
              { id: { in: refs.map((row) => row.id) } },
              { descricao: contains },
              { equipamento: { nome: contains } },
            ]
          : undefined,
      };
      const rows = await tx.manutencao.findMany({
        where,
        include: scope,
        orderBy: [{ dataInicio: 'desc' }, { id: 'desc' }],
        ...page(query),
      });
      const filteredTotal = await tx.manutencao.count({ where });
      const counts = await tx.manutencao.groupBy({
        where: { empresaId },
        by: ['status'],
        _count: true,
      });
      return {
        status: 'ready',
        rows: rows.map(summary),
        filteredTotal,
        counts: Object.fromEntries(
          counts.map((row) => [row.status, row._count]),
        ),
      };
    }, repeatableRead);
  }

  detail(actor: AuthContext, id: string) {
    return this.db.$transaction(async (tx) => {
      const row = found(
        await tx.manutencao.findUnique({
          where: { empresaId: actor.companyId, id },
          include: {
            ...scope,
            regularizacoes: {
              orderBy: { dataRegularizacao: 'asc' },
              include: { registradoPor: { select: { nome: true } } },
            },
          },
        }),
      );
      const writtenOff = row.regularizacoes.reduce(
        (sum, reg) =>
          sum + (reg.tipo === 'BAIXA_DEFINITIVA' ? reg.quantidade : 0),
        0,
      );
      const pending = (row.quantidadeIrrecuperavel ?? 0) - writtenOff;
      const affected =
        pending > 0
          ? await affectedReservations(tx, actor.companyId, row.equipamento)
          : [];
      return {
        status: 'ready',
        details: {
          ...summary(row),
          pending,
          affectedReservations: affected,
          writtenOff,
          regularizations: row.regularizacoes.map((item) => ({
            id: item.id,
            type: item.tipo,
            quantity: item.quantidade,
            reason: item.justificativa,
            effectiveAt: item.dataRegularizacao,
            registeredBy: item.registradoPor.nome,
            movementId: item.movimentacaoEstoqueId,
          })),
          permissions: {
            edit: row.status === 'EM_ANDAMENTO',
            complete: row.status === 'EM_ANDAMENTO',
            writeOff:
              canPerformWriteOff(actor) &&
              row.status === 'CONCLUIDA' &&
              pending > 0,
          },
        },
      };
    }, repeatableRead);
  }

  create(actor: AuthContext, input: CreateMaintenance) {
    return mutate(this.db, async (tx) => {
      const empresaId = actor.companyId;
      const incident = input.incidentId
        ? await lockIncident(tx, empresaId, input.incidentId)
        : null;
      const [equipment] = await readEquipment(
        tx,
        empresaId,
        [input.equipmentId],
        true,
      );
      const now = await databaseClock(tx);
      if (incident) {
        confirmed(incident);
        if (
          incident.tipo !== 'AVARIA' ||
          incident.equipamentoId !== equipment.id
        )
          conflict('maintenance-incident-mismatch');
        if (
          incident.status === 'RESOLVIDA' ||
          (incident.confirmadoEm && incident.confirmadoEm > now)
        )
          conflict('maintenance-incident-ineligible');
        if (
          input.quantity >
          (await incidentBalance(tx, empresaId, incident.id)).awaiting
        )
          conflict('incident-quantity-exceeded');
      } else {
        if (equipment.status !== 'ATIVO')
          conflict('maintenance-inactive-equipment');
        const peak =
          (await equipmentPeaks(tx, empresaId, [equipment.id], now)).get(
            equipment.id,
          ) ?? 0n;
        if (
          !equipmentAvailability(equipment, peak, BigInt(input.quantity))
            .sufficient
        )
          conflict('maintenance-insufficient-capacity');
      }
      const row = await tx.manutencao.create({
        data: {
          empresaId,
          equipamentoId: equipment.id,
          ocorrenciaId: incident?.id,
          registradoPorId: actor.userId,
          status: 'EM_ANDAMENTO',
          descricao: input.description,
          quantidade: input.quantity,
          dataInicio: now,
          observacoes: input.notes || null,
        },
        select: { id: true },
      });
      if (incident) await updateTreatment(tx, actor, incident.id, now);
      return row;
    });
  }

  update(actor: AuthContext, id: string, input: MaintenanceUpdate) {
    return mutate(this.db, async (tx) => {
      const { maintenance } = await lockMaintenance(tx, actor.companyId, id);
      if (maintenance.status !== 'EM_ANDAMENTO')
        conflict('maintenance-already-completed');
      if (input.description === undefined && input.notes === undefined)
        throw new BadRequestException('maintenance-update-empty');
      await tx.manutencao.update({
        where: { empresaId: actor.companyId, id },
        data: {
          descricao: input.description,
          observacoes:
            input.notes === undefined ? undefined : input.notes || null,
        },
      });
    });
  }

  complete(actor: AuthContext, id: string, input: CompleteMaintenance) {
    return mutate(this.db, async (tx) => {
      const empresaId = actor.companyId;
      const { maintenance, equipment } = await lockMaintenance(
        tx,
        empresaId,
        id,
      );
      if (maintenance.status !== 'EM_ANDAMENTO')
        conflict('maintenance-already-completed');
      if (input.recovered + input.unrecoverable !== maintenance.quantidade)
        conflict('maintenance-result-mismatch');
      const at = new Date(input.effectiveAt),
        now = await databaseClock(tx);
      if (
        !Number.isFinite(at.getTime()) ||
        at < maintenance.dataInicio ||
        at > now
      )
        throw new BadRequestException('maintenance-invalid-time');
      await validatePastCapacity(
        tx,
        empresaId,
        [equipment],
        new Map(),
        at,
        now,
        now,
        undefined,
        false,
      );
      await tx.manutencao.update({
        where: { empresaId, id },
        data: {
          status: 'CONCLUIDA',
          dataConclusao: at,
          dataLiberacao: input.recovered > 0 ? at : null,
          concluidoPorId: actor.userId,
          quantidadeRecuperada: input.recovered,
          quantidadeIrrecuperavel: input.unrecoverable,
          custoEfetivo: money(input.costCents),
        },
      });
      if (input.recovered > 0)
        await tx.regularizacaoOcorrencia.create({
          data: {
            empresaId,
            ocorrenciaId: maintenance.ocorrenciaId,
            manutencaoId: id,
            registradoPorId: actor.userId,
            tipo: 'REPARO',
            quantidade: input.recovered,
            justificativa: 'Unidades recuperadas na conclusão da manutenção.',
            dataRegularizacao: at,
          },
        });
      if (maintenance.ocorrenciaId)
        await updateTreatment(tx, actor, maintenance.ocorrenciaId, now);
      return { id };
    });
  }
}
