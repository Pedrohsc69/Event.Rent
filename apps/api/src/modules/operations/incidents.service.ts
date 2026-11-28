import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { Prisma, StatusOcorrencia } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { affectedReservations } from './affected-reservations';
import { readIncidentAnnotations } from './incident-annotations';
import { handoffDemand } from '../handoffs/handoff-demand';
import { literalSearch } from '../inventory/inventory-policy';
import type {
  ComplementIncident,
  CreatePreliminary,
  OperationsQuery,
} from './operations.dto';
import { treatmentBalance } from './regularizations.service';
import {
  canPerformWriteOff,
  cents,
  conflict,
  confirmed,
  dates,
  found,
  lockIncident,
  lockReservation,
  money,
  mutate,
  page,
  repeatableRead,
} from './operations.store';

const scope = {
  equipamento: { select: { id: true, nome: true, quantidadeTotal: true } },
  kit: { select: { id: true, nome: true } },
  reserva: {
    select: {
      id: true,
      dataInicio: true,
      dataFim: true,
      devolucao: { select: { id: true, dataDevolucao: true } },
      orcamento: {
        select: {
          cliente: { select: { id: true, nome: true } },
          evento: { select: { nome: true } },
        },
      },
    },
  },
  registradoPor: { select: { id: true, nome: true } },
} satisfies Prisma.OcorrenciaInclude;

function summary(row: Prisma.OcorrenciaGetPayload<{ include: typeof scope }>) {
  return {
    id: row.id,
    reservationId: row.reservaId,
    client: row.reserva.orcamento.cliente.nome,
    event: row.reserva.orcamento.evento.nome,
    equipment: row.equipamento,
    kit: row.kit,
    type: row.tipo,
    origin: row.origem,
    status: row.status,
    description: row.descricao,
    quantity: row.quantidadeAfetada,
    confirmedAt: row.confirmadoEm,
    createdAt: row.criadoEm,
    updatedAt: row.atualizadoEm,
    registeredBy: row.registradoPor.nome,
  };
}

@Injectable()
export class IncidentsService {
  private readonly logger = new Logger(IncidentsService.name);
  constructor(private readonly db: PrismaService) {}

  list(actor: AuthContext, query: OperationsQuery) {
    const empresaId = actor.companyId;
    const search = literalSearch(query.search.trim());
    const contains = { contains: search, mode: 'insensitive' as const };
    if (
      query.status &&
      !Object.values(StatusOcorrencia).some((status) => status === query.status)
    )
      throw new BadRequestException('operational-invalid-status');
    return this.db.$transaction(async (tx) => {
      const references = /^[a-f0-9-]{1,36}$/i.test(search)
        ? await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM ocorrencias WHERE empresa_id=${empresaId}::uuid AND (id::text LIKE ${search.toLowerCase() + '%'} OR reserva_id::text LIKE ${search.toLowerCase() + '%'})
      `
        : [];
      const where: Prisma.OcorrenciaWhereInput = {
        empresaId,
        status: query.status as StatusOcorrencia | undefined,
        tipo: query.type,
        origem: query.origin,
        confirmadoEm:
          query.confirmed === 'yes'
            ? { not: null }
            : query.confirmed === 'no'
              ? null
              : undefined,
        reservaId: query.reservationId,
        equipamentoId: query.equipmentId,
        criadoEm: dates(query),
        reserva: query.clientId
          ? { orcamento: { clienteId: query.clientId } }
          : undefined,
        OR: search
          ? [
              { id: { in: references.map((row) => row.id) } },
              { descricao: contains },
              { equipamento: { nome: contains } },
              { reserva: { orcamento: { cliente: { nome: contains } } } },
              { reserva: { orcamento: { evento: { nome: contains } } } },
            ]
          : undefined,
      };
      const rows = await tx.ocorrencia.findMany({
        where,
        include: scope,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        ...page(query),
      });
      const filteredTotal = await tx.ocorrencia.count({ where });
      const counts = await tx.ocorrencia.groupBy({
        where: { empresaId },
        by: ['status'],
        _count: true,
      });
      const types = await tx.ocorrencia.groupBy({
        where: { empresaId },
        by: ['tipo'],
        _count: true,
      });
      return {
        status: 'ready',
        rows: rows.map(summary),
        filteredTotal,
        counts: Object.fromEntries(
          counts.map((row) => [row.status, row._count]),
        ),
        typeCounts: Object.fromEntries(
          types.map((row) => [row.tipo, row._count]),
        ),
      };
    }, repeatableRead);
  }

  detail(actor: AuthContext, id: string) {
    return this.db.$transaction(async (tx) => {
      const row = found(
        await tx.ocorrencia.findUnique({
          where: { empresaId: actor.companyId, id },
          include: {
            ...scope,
            resolvidoPor: { select: { nome: true } },
            itemDevolucao: {
              select: { descricaoAvaria: true, descricaoPerda: true },
            },
            manutencoes: { orderBy: { dataInicio: 'asc' } },
            cobrancas: { orderBy: { criadoEm: 'asc' } },
            regularizacoes: {
              orderBy: { dataRegularizacao: 'asc' },
              include: { registradoPor: { select: { nome: true } } },
            },
            transferenciaRecebida: { select: { ocorrenciaId: true, id: true } },
          },
        }),
      );
      const balance = treatmentBalance(row);
      const annotationHistory = await readIncidentAnnotations(
        tx,
        actor.companyId,
        row.anotacoes,
      );
      if (annotationHistory.annotationsIncomplete)
        this.logger.warn(
          `Histórico de anotações parcialmente indisponível na ocorrência ${row.id}`,
        );
      const affected =
        row.tipo === 'PERDA' && row.equipamento && balance.pending > 0
          ? await affectedReservations(tx, actor.companyId, row.equipamento)
          : [];
      return {
        status: 'ready',
        details: {
          ...summary(row),
          balance,
          affectedReservations: affected,
          returnId: row.reserva.devolucao?.id,
          inspectionDescription:
            row.tipo === 'AVARIA'
              ? row.itemDevolucao?.descricaoAvaria
              : row.itemDevolucao?.descricaoPerda,
          startAt: row.reserva.dataInicio,
          endAt: row.reserva.dataFim,
          returnedAt: row.reserva.devolucao?.dataDevolucao,
          delayMilliseconds:
            row.tipo === 'ATRASO' && row.reserva.devolucao
              ? Math.max(
                  0,
                  row.reserva.devolucao.dataDevolucao.getTime() -
                    row.reserva.dataFim.getTime(),
                )
              : undefined,
          resolvedAt: row.resolvidoEm,
          resolvedBy: row.resolvidoPor?.nome,
          discardReason: row.justificativaDescarte,
          ...annotationHistory,
          estimatedCostCents:
            row.valorEstimadoManutencao === null
              ? null
              : cents(row.valorEstimadoManutencao),
          transferFrom: row.transferenciaRecebida?.ocorrenciaId,
          maintenance: row.manutencoes.map((item) => ({
            id: item.id,
            status: item.status,
            description: item.descricao,
            quantity: item.quantidade,
            startAt: item.dataInicio,
            completedAt: item.dataConclusao,
          })),
          charges: row.cobrancas.map((item) => ({
            id: item.id,
            status: item.status,
            valueCents: cents(item.valor),
            description: item.descricao,
          })),
          regularizations: row.regularizacoes.map((item) => ({
            id: item.id,
            type: item.tipo,
            quantity: item.quantidade,
            reason: item.justificativa,
            effectiveAt: item.dataRegularizacao,
            registeredBy: item.registradoPor.nome,
            destinationId: item.ocorrenciaDestinoId,
            maintenanceId: item.manutencaoId,
            movementId: item.movimentacaoEstoqueId,
          })),
          permissions: {
            complement: row.status !== 'DESCARTADA',
            charge: !!row.confirmadoEm && row.status !== 'DESCARTADA',
            resolve:
              !!row.confirmadoEm &&
              row.tipo === 'ATRASO' &&
              row.status === 'PENDENTE',
            maintenance:
              !!row.confirmadoEm &&
              row.tipo === 'AVARIA' &&
              balance.awaiting > 0,
            recover:
              !!row.confirmadoEm && row.tipo === 'PERDA' && balance.pending > 0,
            writeOff:
              canPerformWriteOff(actor) &&
              !!row.confirmadoEm &&
              row.tipo === 'PERDA' &&
              balance.pending > 0,
          },
        },
      };
    }, repeatableRead);
  }

  preliminary(actor: AuthContext, input: CreatePreliminary) {
    return mutate(this.db, async (tx) => {
      const empresaId = actor.companyId;
      await lockReservation(tx, empresaId, input.reservationId);
      const row = found(
        await tx.reserva.findUnique({
          where: { empresaId, id: input.reservationId },
          include: {
            entrega: { select: { id: true } },
            itens: { include: { componentes: true, itemEntrega: true } },
          },
        }),
      );
      if (row.status !== 'EM_ANDAMENTO' || !row.entrega)
        conflict('incident-reservation-ineligible');
      if (input.type === 'ATRASO') {
        if (input.equipmentId || input.quantity || input.kitId)
          throw new BadRequestException('incident-delay-has-no-equipment');
        if (row.dataFim >= new Date()) conflict('incident-delay-not-occurred');
      } else {
        if (!input.equipmentId || !input.quantity)
          throw new BadRequestException(
            'incident-equipment-and-quantity-required',
          );
        const equipment = found(
          await tx.equipamento.findUnique({
            where: { empresaId, id: input.equipmentId },
            select: { id: true },
          }),
        );
        const delivered = row.itens.filter(
          (item) => item.itemEntrega?.quantidadeEntregue === item.quantidade,
        );
        const demand = handoffDemand(delivered).get(equipment.id);
        if (!demand || BigInt(input.quantity) > demand.quantity)
          conflict('incident-quantity-exceeded');
        if (input.kitId) {
          const kit = found(
            await tx.kit.findUnique({
              where: { empresaId, id: input.kitId },
              select: { id: true },
            }),
          );
          if (
            !delivered.some(
              (item) =>
                item.kitId === kit.id &&
                item.componentes.some(
                  (part) => part.equipamentoId === equipment.id,
                ),
            )
          )
            conflict('incident-kit-mismatch');
        }
      }
      return tx.ocorrencia.create({
        data: {
          empresaId,
          reservaId: row.id,
          registradoPorId: actor.userId,
          equipamentoId: input.equipmentId,
          kitId: input.kitId,
          tipo: input.type,
          status: 'PENDENTE',
          origem: 'PRELIMINAR',
          descricao: input.description,
          quantidadeAfetada: input.quantity,
        },
        select: { id: true },
      });
    });
  }

  complement(actor: AuthContext, id: string, input: ComplementIncident) {
    return mutate(this.db, async (tx) => {
      const row = await lockIncident(tx, actor.companyId, id);
      if (row.status === 'DESCARTADA') conflict('incident-discarded');
      if (input.estimatedCostCents !== undefined && row.tipo !== 'AVARIA')
        throw new BadRequestException('incident-estimate-unavailable');
      const notes = Array.isArray(row.anotacoes) ? row.anotacoes : [];
      const estimate = input.estimatedCostCents;
      if (!input.note?.trim() && (estimate === undefined || estimate === null))
        throw new BadRequestException('incident-complement-empty');
      const note: Prisma.InputJsonObject = {
        registeredById: actor.userId,
        createdAt: new Date().toISOString(),
        ...(input.note ? { text: input.note } : {}),
        ...(estimate !== undefined ? { estimatedCostCents: estimate } : {}),
      };
      await tx.ocorrencia.update({
        where: { empresaId: actor.companyId, id },
        data: {
          anotacoes: [...notes, note],
          valorEstimadoManutencao:
            estimate === undefined
              ? undefined
              : estimate === null
                ? null
                : money(estimate),
        },
      });
    });
  }

  resolve(actor: AuthContext, id: string, reason: string) {
    return mutate(this.db, async (tx) => {
      const row = await lockIncident(tx, actor.companyId, id);
      confirmed(row);
      if (row.tipo !== 'ATRASO' || row.status !== 'PENDENTE')
        conflict('incident-resolution-conflict');
      const now = new Date();
      const notes = Array.isArray(row.anotacoes) ? row.anotacoes : [];
      await tx.ocorrencia.update({
        where: { empresaId: actor.companyId, id },
        data: {
          status: 'RESOLVIDA',
          resolvidoEm: now,
          resolvidoPorId: actor.userId,
          anotacoes: [
            ...notes,
            {
              text: reason,
              registeredById: actor.userId,
              createdAt: now.toISOString(),
            },
          ],
        },
      });
    });
  }
}
