import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { repeatableRead } from '../operations/operations.store';
import {
  displayQuantity,
  equipmentOperatingState,
  equipmentOperatingSummary,
} from '../reservations/availability';
import {
  reservationRisks,
  riskItem,
} from '../reservations/reservations.service';
import { dashboardPeriod, dashboardPeriodSummary } from './dashboard-period';

@Injectable()
export class DashboardService {
  constructor(private readonly db: PrismaService) {}

  read(empresaId: string, month?: string) {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const period = await dashboardPeriod(tx, month);
      const now = period.referenceAt;
      const scope = { empresaId };
      const pendingDeliveries = { ...scope, status: 'CONFIRMADA' as const };
      const activeRentals = { ...scope, status: 'EM_ANDAMENTO' as const };
      const maintenanceInProgress = {
        ...scope,
        status: 'EM_ANDAMENTO' as const,
      };
      const unresolved = {
        ...scope,
        status: {
          in: ['PENDENTE', 'EM_TRATAMENTO'] as ('PENDENTE' | 'EM_TRATAMENTO')[],
        },
      };
      const clients = await tx.cliente.count({
        where: { ...scope, status: 'ATIVO' },
      });
      const quotes = await tx.orcamento.count({
        where: { ...scope, status: 'ENVIADO' },
      });
      const grouped = await tx.reserva.groupBy({
        by: ['status'],
        where: scope,
        _count: true,
      });
      const reservationStatus = {
        CONFIRMADA: 0,
        EM_ANDAMENTO: 0,
        FINALIZADA: 0,
        CANCELADA: 0,
      };
      for (const { status, _count } of grouped)
        reservationStatus[status] = _count;
      const missedDeliveries = await tx.reserva.count({
        where: { ...pendingDeliveries, dataFim: { lte: now } },
      });
      const overdueReturns = await tx.reserva.count({
        where: { ...activeRentals, dataFim: { lte: now } },
      });
      const preliminaryIncidents = await tx.ocorrencia.count({
        where: { ...unresolved, confirmadoEm: null },
      });
      const pendingIncidents = await tx.ocorrencia.count({
        where: { ...unresolved, confirmadoEm: { not: null } },
      });
      const ongoingMaintenance = await tx.manutencao.count({
        where: maintenanceInProgress,
      });

      const equipment = await tx.equipamento.findMany({
        where: scope,
        select: { id: true, status: true, quantidadeTotal: true },
      });
      const states = await equipmentOperatingState(
        tx,
        empresaId,
        equipment.map(({ id }) => id),
        now,
      );
      const totals = {
        registered: 0n,
        available: 0n,
        external: 0n,
        damaged: 0n,
        lost: 0n,
        maintenance: 0n,
        unrecoverable: 0n,
      };
      for (const { id, status, quantidadeTotal } of equipment) {
        const summary = equipmentOperatingSummary(
          quantidadeTotal,
          status === 'ATIVO',
          states.get(id),
        );
        totals.registered += BigInt(quantidadeTotal);
        totals.available += BigInt(summary.immediateAvailable);
        totals.external += BigInt(summary.externalQuantity);
        totals.damaged += BigInt(summary.damagedQuantity);
        totals.lost += BigInt(summary.lostQuantity);
        totals.maintenance += BigInt(summary.maintenanceQuantity);
        totals.unrecoverable += BigInt(summary.unrecoverableQuantity);
      }

      const openConfirmations = { ...pendingDeliveries, dataFim: { gt: now } };
      const candidates = await tx.reserva.findMany({
        where: openConfirmations,
        select: {
          id: true,
          status: true,
          dataInicio: true,
          dataFim: true,
          itens: { select: riskItem },
        },
      });
      const risks = await reservationRisks(tx, empresaId, candidates, now);
      const reservationsAtRisk = [...risks.values()].filter(
        (items) => items.length > 0,
      ).length;
      const upcoming = await tx.reserva.findMany({
        where: openConfirmations,
        orderBy: [{ dataInicio: 'asc' }, { id: 'asc' }],
        take: 7,
        select: {
          id: true,
          dataInicio: true,
          dataFim: true,
          orcamento: {
            select: {
              cliente: { select: { nome: true } },
              evento: { select: { nome: true, local: true } },
            },
          },
        },
      });
      const summary = await dashboardPeriodSummary(
        tx,
        empresaId,
        period.start,
        period.end,
      );
      return {
        status: 'ready' as const,
        ...period,
        counts: {
          clients,
          equipment: equipment.length,
          quotes,
          reservations: reservationStatus.CONFIRMADA,
        },
        reservationStatus,
        stock: {
          registered: displayQuantity(totals.registered),
          available: displayQuantity(totals.available),
          external: displayQuantity(totals.external),
          damaged: displayQuantity(totals.damaged),
          lost: displayQuantity(totals.lost),
          maintenance: displayQuantity(totals.maintenance),
          unrecoverable: displayQuantity(totals.unrecoverable),
        },
        pending: {
          missedDeliveries,
          overdueReturns,
          preliminaryIncidents,
          pendingIncidents,
          ongoingMaintenance,
          reservationsAtRisk,
        },
        upcomingRentals: upcoming.map(
          ({ id, dataInicio, dataFim, orcamento }) => ({
            id,
            client: orcamento.cliente.nome,
            event: orcamento.evento.nome,
            venue: orcamento.evento.local,
            startDate: dataInicio,
            endDate: dataFim,
            atRisk: (risks.get(id)?.length ?? 0) > 0,
          }),
        ),
        ...summary,
      };
    }, repeatableRead);
  }
}
