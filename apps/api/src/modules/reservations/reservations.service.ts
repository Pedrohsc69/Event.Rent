import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ReservationConflict } from '../../common/filters/reservation-conflict.exception';
import { literalSearch } from '../inventory/inventory-policy';
import { operationTotals } from '../operations/operations.store';
import { toCents } from '../quotes/quote-calculations';
import { detailSelect } from '../quotes/quote-presentation';
import { inspectConversion } from './conversion';
import {
  displayQuantity,
  operationalWindows,
  peakCommitted,
  readEquipment,
} from './availability';
import { handoffDemand } from '../handoffs/handoff-demand';
import { reservationStatuses, type ReservationQuery } from './reservations.dto';

const readCommitted = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
} as const;
const repeatableRead = {
  isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
} as const;
const operationalReasons = {
  external: 'Posse externa',
  damaged: 'Avaria',
  lost: 'Perda',
  maintenance: 'Manutenção',
  unrecoverable: 'Unidades irrecuperáveis',
} as const;
type Tx = Prisma.TransactionClient;
const select = {
  id: true,
  orcamentoId: true,
  dataInicio: true,
  dataFim: true,
  status: true,
  numeroDiarias: true,
  valorTotal: true,
  observacoes: true,
  criadoEm: true,
  atualizadoEm: true,
  entrega: { select: { id: true } },
  devolucao: {
    select: {
      id: true,
      dataDevolucao: true,
      itens: { select: { quantidadeAvariada: true, quantidadePerdida: true } },
    },
  },
  orcamento: {
    select: {
      cliente: { select: { nome: true, documento: true } },
      evento: { select: { nome: true } },
    },
  },
} satisfies Prisma.ReservaSelect;
const states = {
  CONFIRMADA: { label: 'Confirmada', tone: 'reserved' },
  EM_ANDAMENTO: { label: 'Em andamento', tone: 'rented' },
  FINALIZADA: { label: 'Finalizada', tone: 'returned' },
  CANCELADA: { label: 'Cancelada', tone: 'cancelled' },
} as const;
const reference = (id: string) => id.slice(0, 8).toUpperCase();

export const riskItem = {
  equipamentoId: true,
  quantidade: true,
  descricaoItem: true,
  componentes: {
    select: {
      equipamentoId: true,
      quantidadePorKit: true,
      nomeEquipamento: true,
    },
  },
} satisfies Prisma.ItemReservaSelect;
type RiskInput = Prisma.ReservaGetPayload<{
  select: {
    id: true;
    status: true;
    dataInicio: true;
    dataFim: true;
    itens: { select: typeof riskItem };
  };
}>;
type Risk = {
  equipmentId: string;
  equipmentName: string;
  shortageQuantity: number | string;
  requestedQuantity: number | string;
  availableQuantity: number | string;
  peakCommitted: number | string;
  reasons: string[];
};
export async function reservationRisks(
  tx: Tx,
  companyId: string,
  records: RiskInput[],
  now: Date,
) {
  const eligible = records.filter(
    (row) =>
      row.status === 'CONFIRMADA' && row.dataFim > now && row.itens.length,
  );
  if (!eligible.length) return new Map<string, Risk[]>();
  const demands = eligible.map((row) => ({
    row,
    demand: handoffDemand(row.itens),
  }));
  const ids = [...new Set(demands.flatMap((v) => [...v.demand.keys()]))];
  const equipment = new Map(
    (await readEquipment(tx, companyId, ids)).map((item) => [item.id, item]),
  );
  const until = eligible.reduce(
    (end, row) => (row.dataFim > end ? row.dataFim : end),
    now,
  );
  const windows = await operationalWindows(
    tx,
    companyId,
    ids,
    now,
    until,
    now,
    'forecast',
  );
  const byEquipment = new Map<string, typeof windows>();
  for (const window of windows) {
    const rows = byEquipment.get(window.id);
    if (rows) rows.push(window);
    else byEquipment.set(window.id, [window]);
  }
  return new Map(
    demands.map(({ row, demand }) => {
      const start = row.dataInicio > now ? row.dataInicio : now;
      return [
        row.id,
        [...demand].flatMap(([id, requested]) => {
          const item = equipment.get(id)!;
          const windows = byEquipment.get(id) ?? [];
          const peak = peakCommitted(windows, start, row.dataFim);
          const shortage = peak - BigInt(item.stock);
          if (shortage <= 0n) return [];
          const available = requested.quantity - shortage;
          const reasons = Object.entries(operationalReasons)
            .filter(
              ([kind]) =>
                peakCommitted(
                  windows.filter((window) => window.kind === kind),
                  start,
                  row.dataFim,
                ) > 0n,
            )
            .map(([, label]) => label);
          return [
            {
              equipmentId: id,
              equipmentName: item.name,
              shortageQuantity: displayQuantity(shortage),
              requestedQuantity: displayQuantity(requested.quantity),
              availableQuantity: displayQuantity(
                available > 0n ? available : 0n,
              ),
              peakCommitted: displayQuantity(peak),
              reasons: reasons.length ? reasons : ['Reservas confirmadas'],
            },
          ];
        }),
      ];
    }),
  );
}

function row(
  record: Prisma.ReservaGetPayload<{ select: typeof select }>,
  now: Date,
  risk: Risk[] = [],
) {
  const confirmed = record.status === 'CONFIRMADA';
  return {
    id: record.id,
    number: reference(record.id),
    clientName: record.orcamento.cliente.nome,
    clientDocument: record.orcamento.cliente.documento,
    eventName: record.orcamento.evento.nome,
    period: { startAt: record.dataInicio, endAt: record.dataFim },
    totalCents: toCents(record.valorTotal),
    billingUnits: record.numeroDiarias,
    periodNote:
      confirmed && record.dataFim <= now
        ? 'Período encerrado — entrega não registrada'
        : record.status === 'EM_ANDAMENTO' && record.dataFim < now
          ? 'Devolução pendente após o término previsto'
          : undefined,
    situation: states[record.status],
    deliveryRecorded: !!record.entrega,
    deliveryId: record.entrega?.id,
    returnId: record.devolucao?.id,
    returnLate:
      !!record.devolucao && record.devolucao.dataDevolucao > record.dataFim,
    damaged: record.devolucao?.itens.reduce(
      (sum, item) => sum + item.quantidadeAvariada,
      0,
    ),
    lost: record.devolucao?.itens.reduce(
      (sum, item) => sum + item.quantidadePerdida,
      0,
    ),
    risk,
    permissions: {
      view: true,
      cancel: confirmed && !record.entrega,
      edit: confirmed,
      deliver: confirmed && !record.entrega,
      receive:
        record.status === 'EM_ANDAMENTO' &&
        !!record.entrega &&
        !record.devolucao,
    },
  };
}

async function lockQuote(tx: Tx, empresaId: string, id: string) {
  const [quote] = await tx.$queryRaw<
    { id: string; status: string; updatedAt: Date }[]
  >`
    SELECT id,status,atualizado_em AS "updatedAt" FROM orcamentos
    WHERE empresa_id=${empresaId}::uuid AND id=${id}::uuid FOR UPDATE
  `;
  if (!quote) throw new NotFoundException();
  return quote;
}

async function lockReservation(tx: Tx, empresaId: string, id: string) {
  const [row] = await tx.$queryRaw<{ status: string }[]>`
    SELECT status FROM reservas WHERE empresa_id=${empresaId}::uuid AND id=${id}::uuid FOR UPDATE
  `;
  if (!row) throw new NotFoundException();
  if (row.status !== 'CONFIRMADA')
    throw new ConflictException('reservation-invalid-status');
}

@Injectable()
export class ReservationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(empresaId: string, query: ReservationQuery) {
    const start = query.start ? new Date(query.start) : undefined;
    const end = query.end ? new Date(query.end) : undefined;
    if ((start && !end) || (!start && end) || (start && end && end <= start))
      throw new BadRequestException('invalid-availability-period');
    const search = literalSearch(query.search.trim());
    const scope = { empresaId };
    return this.prisma.$transaction(async (tx) => {
      const references = /^[a-f0-9-]{1,36}$/i.test(search)
        ? await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM reservas WHERE empresa_id=${empresaId}::uuid AND id::text LIKE ${search.toLowerCase() + '%'}
      `
        : [];
      const where: Prisma.ReservaWhereInput = {
        ...scope,
        ...(start &&
          end && { dataInicio: { lt: end }, dataFim: { gt: start } }),
        ...(query.status !== 'all' && {
          status: reservationStatuses[query.status],
        }),
        ...(search && {
          OR: [
            { id: { in: references.map((record) => record.id) } },
            {
              orcamento: {
                cliente: { nome: { contains: search, mode: 'insensitive' } },
              },
            },
            { orcamento: { cliente: { documento: { contains: search } } } },
            {
              orcamento: {
                evento: { nome: { contains: search, mode: 'insensitive' } },
              },
            },
          ],
        }),
      };
      const rows = await tx.reserva.findMany({
        where,
        select: { ...select, itens: { select: riskItem } },
        orderBy: [{ dataInicio: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      const filteredTotal = await tx.reserva.count({ where });
      const groups = await tx.reserva.groupBy({
        by: ['status'],
        where: scope,
        _count: true,
      });
      const now = new Date();
      const risks = await reservationRisks(tx, empresaId, rows, now);
      return {
        status: 'ready',
        rows: rows.map((record) => row(record, now, risks.get(record.id))),
        filteredTotal,
        counts: {
          reserved: 0,
          rented: 0,
          returned: 0,
          cancelled: 0,
          total: groups.reduce((sum, group) => sum + group._count, 0),
          ...Object.fromEntries(
            groups.map((group) => [states[group.status].tone, group._count]),
          ),
        },
        filters: {
          search: { placeholder: 'Buscar por reserva, cliente ou evento…' },
          period: {
            description: 'Reservas com sobreposição ao período selecionado.',
          },
          situations: Object.values(states).map(({ label, tone }) => ({
            label,
            value: tone,
          })),
        },
        canCancel: true,
      };
    }, repeatableRead);
  }

  async detail(empresaId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const record = await tx.reserva.findUnique({
        where: { id, empresaId },
        select: {
          ...select,
          itens: {
            orderBy: { id: 'asc' },
            include: { componentes: { orderBy: { equipamentoId: 'asc' } } },
          },
          ocorrencias: {
            orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              tipo: true,
              status: true,
              descricao: true,
              confirmadoEm: true,
              cobrancas: {
                select: {
                  id: true,
                  descricao: true,
                  status: true,
                  valor: true,
                },
              },
              manutencoes: {
                select: { id: true, descricao: true, status: true },
              },
            },
          },
        },
      });
      if (!record) throw new NotFoundException();
      const now = new Date();
      const risk = (await reservationRisks(tx, empresaId, [record], now)).get(
        id,
      );
      const charges = record.ocorrencias.flatMap((item) =>
        item.cobrancas.map((charge) => ({
          id: charge.id,
          incidentId: item.id,
          description: charge.descricao,
          status: charge.status,
          valueCents: toCents(charge.valor),
        })),
      );
      const totals = operationTotals(toCents(record.valorTotal), charges);
      return {
        status: 'ready',
        details: {
          reservation: row(record, now, risk),
          sourceQuote: {
            id: record.orcamentoId,
            number: reference(record.orcamentoId),
            canView: true,
          },
          notes: record.observacoes ?? '',
          createdAt: record.criadoEm,
          updatedAt: record.atualizadoEm,
          operational: {
            incidents: record.ocorrencias.map((item) => ({
              id: item.id,
              type: item.tipo,
              status: item.status,
              description: item.descricao,
              confirmedAt: item.confirmadoEm,
            })),
            charges,
            maintenance: record.ocorrencias.flatMap((item) =>
              item.manutencoes.map((maintenance) => ({
                id: maintenance.id,
                description: maintenance.descricao,
                status: maintenance.status,
              })),
            ),
            activeChargesCents: displayQuantity(totals.active),
            operationTotalCents: displayQuantity(totals.total),
            deliveredEquipment: record.entrega
              ? [...handoffDemand(record.itens)].map(([equipmentId, item]) => ({
                  id: equipmentId,
                  name: item.name,
                  quantity: displayQuantity(item.quantity),
                }))
              : [],
          },
          items: record.itens.map((item) => ({
            id: item.id,
            name: item.descricaoItem,
            kindLabel: item.tipoItem === 'KIT' ? 'Kit' : 'Equipamento',
            quantity: item.quantidade,
            unitPriceCents: toCents(item.valorDiaria),
            totalCents: toCents(item.valorTotal),
            components: item.componentes.map((part) => ({
              name: part.nomeEquipamento,
              perKit: part.quantidadePorKit,
              quantity: displayQuantity(
                BigInt(part.quantidadePorKit) * BigInt(item.quantidade),
              ),
            })),
          })),
        },
      };
    }, repeatableRead);
  }

  availability(empresaId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const quote = await tx.orcamento.findUnique({
        where: { empresaId, id },
        select: detailSelect,
      });
      if (!quote) throw new NotFoundException();
      return {
        status: 'ready',
        ...(await inspectConversion(tx, empresaId, quote, false)),
      };
    }, repeatableRead);
  }

  convert(empresaId: string, id: string) {
    return this.write(async (tx) => {
      await lockQuote(tx, empresaId, id);
      const quote = await tx.orcamento.findUniqueOrThrow({
        where: { empresaId, id },
        select: detailSelect,
      });
      if (quote.reserva)
        throw new ReservationConflict('quote-already-reserved', {
          reservationId: quote.reserva.id,
        });
      if (quote.status !== 'APROVADO')
        throw new ConflictException('quote-not-approved');
      const report = await inspectConversion(tx, empresaId, quote, true);
      if (!report.canConvert)
        throw new ReservationConflict(
          report.blockers[0]?.code ?? 'reservation-insufficient-availability',
          report,
        );
      const reservation = await tx.reserva.create({
        data: {
          empresaId,
          orcamentoId: id,
          dataInicio: quote.dataInicioLocacao,
          dataFim: quote.dataFimLocacao,
          numeroDiarias: quote.numeroDiarias,
          valorTotal: quote.valorTotal,
        },
        select: { id: true },
      });
      for (const item of quote.itens) {
        const saved = await tx.itemReserva.create({
          data: {
            empresaId,
            reservaId: reservation.id,
            itemOrcamentoId: item.id,
            tipoItem: item.tipoItem,
            equipamentoId: item.equipamentoId,
            kitId: item.kitId,
            descricaoItem: item.descricaoItem,
            quantidade: item.quantidade,
            valorDiaria: item.valorDiaria,
            numeroDiarias: item.numeroDiarias,
            valorTotal: item.valorTotal,
          },
          select: { id: true },
        });
        if (item.componentes.length)
          await tx.componenteItemReserva.createMany({
            data: item.componentes.map((part) => ({
              ...part,
              empresaId,
              itemReservaId: saved.id,
            })),
          });
      }
      return reservation;
    });
  }

  update(empresaId: string, id: string, notes: string) {
    return this.write(async (tx) => {
      await lockReservation(tx, empresaId, id);
      await tx.reserva.update({
        where: { empresaId, id },
        data: { observacoes: notes.trim() || null },
      });
    });
  }

  cancel(empresaId: string, id: string) {
    return this.write(async (tx) => {
      const reservation = await tx.reserva.findUnique({
        where: { empresaId, id },
        select: { orcamentoId: true },
      });
      if (!reservation) throw new NotFoundException();
      const quote = await lockQuote(tx, empresaId, reservation.orcamentoId);
      await lockReservation(tx, empresaId, id);
      if (quote.status !== 'APROVADO')
        throw new ConflictException('reservation-invalid-status');
      const items = await tx.itemReserva.findMany({
        where: { empresaId, reservaId: id },
        select: {
          equipamentoId: true,
          componentes: { select: { equipamentoId: true } },
        },
      });
      const ids = [
        ...new Set(
          items.flatMap((item) =>
            item.equipamentoId
              ? [item.equipamentoId]
              : item.componentes.map((part) => part.equipamentoId),
          ),
        ),
      ];
      await readEquipment(tx, empresaId, ids, true);
      await tx.reserva.update({
        where: { empresaId, id },
        data: { status: 'CANCELADA' },
      });
      await tx.orcamento.update({
        where: { empresaId, id: quote.id },
        data: {
          status: 'CANCELADO',
          atualizadoEm: new Date(
            Math.max(Date.now(), quote.updatedAt.getTime() + 1),
          ),
        },
      });
    });
  }

  private async write<T>(operation: (tx: Tx) => Promise<T>) {
    try {
      return await this.prisma.$transaction(operation, readCommitted);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2028'].includes(error.code)
      )
        throw new ConflictException('reservation-concurrent-change');
      throw error;
    }
  }
}
