import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { ReservationConflict } from '../../common/filters/reservation-conflict.exception';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { databaseClock } from '../../prisma/database-clock';
import { literalSearch } from '../inventory/inventory-policy';
import { lockReservation } from '../operations/operations.store';
import {
  applyReturnCorrection,
  preliminaryIncidents,
  recordReturnIncidents,
  verifyReturnCorrection,
} from '../operations/return-incidents';
import {
  displayQuantity,
  equipmentAvailability,
  equipmentOperatingState,
  equipmentPeaks,
  nonRentalBlocks,
  readEquipment,
} from '../reservations/availability';
import { handoffDemand } from './handoff-demand';
import { validatePastCapacity } from './historical-capacity';
import type {
  CreateDeliveryDto,
  CreateReturnDto,
  HandoffQuery,
  HandoffUpdate,
  UpdateDeliveryDto,
} from './handoffs.dto';

export type HandoffKind = 'delivery' | 'return';
type Tx = Prisma.TransactionClient;
const readCommitted = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
} as const;
const repeatableRead = {
  isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
} as const;
const head = {
  id: true,
  status: true,
  dataInicio: true,
  dataFim: true,
  criadoEm: true,
  orcamento: {
    select: {
      cliente: { select: { nome: true, documento: true } },
      evento: { select: { nome: true, local: true } },
    },
  },
  entrega: {
    select: {
      id: true,
      dataEntrega: true,
      responsavelRecebimento: true,
      observacoes: true,
      criadoEm: true,
      atualizadoEm: true,
      registradoPor: { select: { nome: true } },
    },
  },
  devolucao: {
    select: {
      id: true,
      dataDevolucao: true,
      observacoes: true,
      criadoEm: true,
      atualizadoEm: true,
      registradoPor: { select: { nome: true } },
    },
  },
} satisfies Prisma.ReservaSelect;
const detail = {
  ...head,
  itens: {
    select: {
      id: true,
      quantidade: true,
      descricaoItem: true,
      tipoItem: true,
      equipamentoId: true,
      componentes: {
        select: {
          equipamentoId: true,
          nomeEquipamento: true,
          quantidadePorKit: true,
        },
      },
      itemEntrega: { select: { quantidadeEntregue: true } },
    },
    orderBy: { id: 'asc' },
  },
  devolucao: {
    select: {
      ...head.devolucao.select,
      itens: {
        select: {
          equipamentoId: true,
          quantidadeDevolvida: true,
          quantidadeAvariada: true,
          quantidadePerdida: true,
          descricaoAvaria: true,
          descricaoPerda: true,
        },
        orderBy: { equipamentoId: 'asc' },
      },
    },
  },
} satisfies Prisma.ReservaSelect;
type Head = Prisma.ReservaGetPayload<{ select: typeof head }>;
type Detail = Prisma.ReservaGetPayload<{ select: typeof detail }>;
const ref = (id: string) => id.slice(0, 8).toUpperCase();
const civil = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const dateOnly = (date: Date) => {
  const parts = Object.fromEntries(
    civil.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return parts.year + '-' + parts.month + '-' + parts.day;
};

function presentation(row: Head, kind: HandoffKind, now: Date) {
  const delivery = kind === 'delivery';
  const operation = delivery ? row.entrega : row.devolucao;
  const completed = delivery
    ? row.entrega?.dataEntrega
    : row.devolucao?.dataDevolucao;
  const expected = delivery ? row.dataInicio : row.dataFim;
  const delayed = !delivery && new Date(completed ?? now) > expected;
  const tone = delivery
    ? operation
      ? 'completed'
      : 'pending'
    : operation
      ? 'returned'
      : delayed
        ? 'overdue'
        : 'pending';
  const labels = {
    completed: 'Entregue',
    returned: 'Devolvida',
    overdue: 'Atrasada',
    pending: 'Pendente',
  };
  return {
    key: operation?.id ?? row.id,
    number: ref(operation?.id ?? row.id),
    reservationId: row.id,
    clientName: row.orcamento.cliente.nome,
    clientDocument: row.orcamento.cliente.documento,
    eventName: row.orcamento.evento.nome,
    eventLocation: row.orcamento.evento.local ?? undefined,
    rentalPeriod: {
      startDate: dateOnly(row.dataInicio),
      endDate: dateOnly(row.dataFim),
    },
    startAt: row.dataInicio,
    endAt: row.dataFim,
    schedule: {
      expectedAt: expected,
      completedAt: completed,
      receivedBy: row.entrega?.responsavelRecebimento,
      delayLabel: delayed ? 'Atraso na devolução' : undefined,
    },
    situation: { tone, label: labels[tone] },
    detailsReference: {
      kind: operation ? kind : 'reservation',
      id: operation?.id ?? row.id,
    },
  };
}

function deliveredItems(row: Detail) {
  if (
    !row.entrega ||
    !row.itens.length ||
    row.itens.some(
      (item) => item.itemEntrega?.quantidadeEntregue !== item.quantidade,
    )
  )
    throw new ConflictException('handoff-invalid-snapshot');
  return row.itens;
}

function time(value: string, now: Date) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date > now)
    throw new BadRequestException('handoff-invalid-time');
  return date;
}
function validateDeliveryTime(date: Date, row: Detail) {
  if (
    date < row.criadoEm ||
    date >= row.dataFim ||
    (row.devolucao && date > row.devolucao.dataDevolucao)
  )
    throw new ConflictException('delivery-outside-contract');
}

async function lockedReservation(tx: Tx, empresaId: string, id: string) {
  await lockReservation(tx, empresaId, id);
  return tx.reserva.findUniqueOrThrow({
    where: { empresaId, id },
    select: detail,
  });
}

function view(
  row: Detail,
  kind: HandoffKind,
  now: Date,
  impediments: string[],
  shortages: Awaited<ReturnType<typeof deliveryShortages>>,
) {
  const delivery = kind === 'delivery';
  const operation = delivery ? row.entrega : row.devolucao;
  const record = presentation(row, kind, now);
  const byEquipment = new Map(
    row.devolucao?.itens.map((item) => [item.equipamentoId, item]),
  );
  const items = delivery
    ? row.itens.map((item) => ({
        id: item.id,
        name: item.descricaoItem,
        kindLabel: item.tipoItem === 'KIT' ? 'Kit' : 'Equipamento',
        quantity: item.itemEntrega?.quantidadeEntregue ?? item.quantidade,
        components: item.componentes.map((part) => ({
          id: part.equipamentoId,
          name: part.nomeEquipamento,
          quantity: part.quantidadePorKit,
        })),
      }))
    : [...handoffDemand(deliveredItems(row))].map(([id, demand]) => {
        const current = byEquipment.get(id);
        return {
          id,
          name: demand.name,
          kindLabel: 'Equipamento',
          expectedQuantity: displayQuantity(demand.quantity),
          returnedQuantity: current?.quantidadeDevolvida,
          damaged: current?.quantidadeAvariada,
          lost: current?.quantidadePerdida,
          fit:
            current && current.quantidadeDevolvida - current.quantidadeAvariada,
          damageDescription: current?.descricaoAvaria,
          lossDescription: current?.descricaoPerda,
        };
      });
  return {
    status: 'ready',
    details: {
      ...(delivery ? { delivery: record } : { record }),
      reservationId: row.id,
      reservationNumber: ref(row.id),
      deliveryId: row.entrega?.id,
      returnId: row.devolucao?.id,
      deliveryAt: row.entrega?.dataEntrega,
      recordedBy: operation?.registradoPor.nome,
      createdAt: operation?.criadoEm,
      updatedAt: operation?.atualizadoEm,
      notes: operation?.observacoes ?? '',
      impediments,
      shortages,
      canRegister: delivery
        ? row.status === 'CONFIRMADA' && !row.entrega
        : row.status === 'EM_ANDAMENTO' && !!row.entrega && !row.devolucao,
      canEdit: !!operation,
      items,
    },
  };
}

async function validateCapacity(
  tx: Tx,
  companyId: string,
  row: Detail,
  at: Date,
) {
  const demand = handoffDemand(row.itens);
  const ids = [...demand.keys()];
  const equipment = await readEquipment(tx, companyId, ids, true);
  const now = await databaseClock(tx);
  if (equipment.some((item) => item.status !== 'ATIVO'))
    throw new ConflictException('handoff-inactive-equipment');
  const previous = row.entrega?.dataEntrega;
  if (previous) {
    const increasesOccupation = at < previous;
    await validatePastCapacity(
      tx,
      companyId,
      equipment,
      demand,
      increasesOccupation ? at : previous,
      increasesOccupation ? previous : at,
      now,
      row.id,
      increasesOccupation,
    );
    return;
  }
  await validatePastCapacity(
    tx,
    companyId,
    equipment,
    demand,
    at,
    now,
    now,
    row.id,
  );
  const missing = await deliveryShortages(
    tx,
    companyId,
    row,
    equipment,
    demand,
    now,
  );
  if (missing.length)
    throw new ReservationConflict('handoff-insufficient-capacity', {
      equipment: missing,
    });
}

async function deliveryShortages(
  tx: Tx,
  companyId: string,
  row: Detail,
  equipment: Awaited<ReturnType<typeof readEquipment>>,
  demand: ReturnType<typeof handoffDemand>,
  now: Date,
) {
  const ids = [...demand.keys()];
  const physical = await equipmentOperatingState(
    tx,
    companyId,
    ids,
    now,
    row.id,
  );
  const forecast =
    row.dataFim > now
      ? await equipmentPeaks(
          tx,
          companyId,
          ids,
          now,
          row.dataFim,
          'forecast',
          now,
          row.id,
        )
      : new Map<string, bigint>();
  return equipment
    .map((item) => {
      const state = physical.get(item.id);
      const held = (state?.external ?? 0n) + nonRentalBlocks(state);
      const peak = forecast.get(item.id) ?? 0n;
      return equipmentAvailability(
        item,
        held > peak ? held : peak,
        demand.get(item.id)?.quantity,
      );
    })
    .filter((item) => !item.sufficient);
}

@Injectable()
export class HandoffsService {
  constructor(private readonly db: PrismaService) {}

  list(empresaId: string, kind: HandoffKind, query: HandoffQuery) {
    const start = query.start ? new Date(query.start) : undefined,
      end = query.end ? new Date(query.end) : undefined;
    if ((start && !end) || (!start && end) || (start && end && end <= start))
      throw new BadRequestException('handoff-invalid-time');
    const now = new Date();
    const delivery = kind === 'delivery';
    const completed: Prisma.ReservaWhereInput = delivery
      ? { entrega: { isNot: null } }
      : { devolucao: { isNot: null } };
    const pending: Prisma.ReservaWhereInput = delivery
      ? { status: 'CONFIRMADA', entrega: { is: null } }
      : { status: 'EM_ANDAMENTO', devolucao: { is: null } };
    const overdue: Prisma.ReservaWhereInput = {
      ...pending,
      dataFim: { lte: now },
    };
    const open: Prisma.ReservaWhereInput = delivery
      ? pending
      : { ...pending, dataFim: { gt: now } };
    const filter =
      query.status === 'awaiting'
        ? pending
        : query.status === 'overdue' && !delivery
          ? overdue
          : query.status === 'pending'
            ? open
            : query.status === 'completed' || query.status === 'returned'
              ? completed
              : { OR: [completed, pending] };
    const search = literalSearch(query.search.trim());
    return this.db.$transaction(async (tx) => {
      const references = /^[a-f0-9-]{1,36}$/i.test(search)
        ? await tx.$queryRaw<{ id: string }[]>`
        SELECT r.id FROM reservas r LEFT JOIN entregas e ON e.empresa_id=r.empresa_id AND e.reserva_id=r.id
        LEFT JOIN devolucoes d ON d.empresa_id=r.empresa_id AND d.reserva_id=r.id
        WHERE r.empresa_id=${empresaId}::uuid AND (r.id::text LIKE ${search.toLowerCase() + '%'} OR
          ${delivery ? Prisma.sql`e.id` : Prisma.sql`d.id`}::text LIKE ${search.toLowerCase() + '%'})
      `
        : [];
      const where: Prisma.ReservaWhereInput = {
        empresaId,
        AND: [
          filter,
          ...(search
            ? [
                {
                  OR: [
                    { id: { in: references.map((row) => row.id) } },
                    {
                      orcamento: {
                        cliente: {
                          nome: {
                            contains: search,
                            mode: 'insensitive' as const,
                          },
                        },
                      },
                    },
                    {
                      orcamento: {
                        cliente: { documento: { contains: search } },
                      },
                    },
                    {
                      orcamento: {
                        evento: {
                          nome: {
                            contains: search,
                            mode: 'insensitive' as const,
                          },
                        },
                      },
                    },
                  ],
                },
              ]
            : []),
          ...(start && end
            ? [
                {
                  OR: delivery
                    ? [
                        { entrega: { dataEntrega: { gte: start, lt: end } } },
                        { ...pending, dataInicio: { gte: start, lt: end } },
                      ]
                    : [
                        {
                          devolucao: { dataDevolucao: { gte: start, lt: end } },
                        },
                        { ...pending, dataFim: { gte: start, lt: end } },
                      ],
                },
              ]
            : []),
        ],
      };
      const rows = await tx.reserva.findMany({
        where,
        select: head,
        orderBy: [{ dataInicio: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      const filteredTotal = await tx.reserva.count({ where });
      const done = await tx.reserva.count({
        where: { empresaId, ...completed },
      });
      const waiting = await tx.reserva.count({ where: { empresaId, ...open } });
      const late = delivery
        ? 0
        : await tx.reserva.count({ where: { empresaId, ...overdue } });
      return {
        status: 'ready',
        rows: rows.map((row) => presentation(row, kind, now)),
        filteredTotal,
        counts: delivery
          ? { total: done + waiting, completed: done, pending: waiting }
          : { returned: done, pending: waiting, overdue: late },
        filters: {
          search: { placeholder: 'Buscar por número, cliente ou evento…' },
          situations: delivery
            ? [
                { value: 'completed', label: 'Entregue' },
                { value: 'pending', label: 'Pendente' },
              ]
            : [
                { value: 'returned', label: 'Devolvida' },
                { value: 'pending', label: 'Pendente' },
                { value: 'overdue', label: 'Atrasada' },
                { value: 'awaiting', label: 'Aguardando devolução' },
              ],
          period: {
            description:
              'Data efetiva para registros concluídos ou prevista para pendências.',
          },
        },
      };
    }, repeatableRead);
  }

  get(empresaId: string, kind: HandoffKind, id: string, byReservation = false) {
    const filter = byReservation
      ? { id }
      : kind === 'delivery'
        ? { entrega: { id } }
        : { devolucao: { id } };
    return this.db.$transaction(async (tx) => {
      const row = await tx.reserva.findFirst({
        where: { empresaId, ...filter },
        select: detail,
      });
      if (!row) throw new NotFoundException();
      if (
        byReservation &&
        (kind === 'delivery'
          ? !row.entrega && row.status !== 'CONFIRMADA'
          : !row.entrega)
      )
        throw new ConflictException('handoff-reservation-ineligible');
      const now = new Date();
      const impediments: string[] = [];
      let shortages: Awaited<ReturnType<typeof deliveryShortages>> = [];
      if (kind === 'delivery' && !row.entrega) {
        const demand = handoffDemand(row.itens);
        const equipment = await readEquipment(tx, empresaId, [
          ...demand.keys(),
        ]);
        const inactive = equipment.filter((item) => item.status !== 'ATIVO');
        if (inactive.length)
          impediments.push(
            'Equipamentos inativos: ' +
              inactive.map((item) => item.name).join(', '),
          );
        if (row.dataFim <= now)
          impediments.push(
            'Período encerrado. Informe o horário efetivo anterior ao término para o registro retroativo.',
          );
        shortages = await deliveryShortages(
          tx,
          empresaId,
          row,
          equipment,
          demand,
          now,
        );
      }
      const result = view(row, kind, now, impediments, shortages);
      if (kind !== 'return') return result;
      const pending = result.details.canRegister
        ? await preliminaryIncidents(tx, empresaId, row.id)
        : [];
      const actual = row.devolucao
        ? await tx.ocorrencia.findMany({
            where: {
              empresaId,
              reservaId: row.id,
              confirmadoEm: { not: null },
            },
            select: {
              id: true,
              tipo: true,
              descricao: true,
              equipamento: { select: { nome: true } },
            },
            orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
          })
        : [];
      return {
        ...result,
        details: {
          ...result.details,
          preliminaryIncidents: pending.map((item) => ({
            id: item.id,
            type: item.tipo,
            equipmentId: item.equipamentoId,
            quantity: item.quantidadeAfetada,
            description: item.descricao,
          })),
          incidents: actual.map((item) => ({
            id: item.id,
            label: item.tipo,
            itemLabel: item.equipamento?.nome,
            summary: item.descricao,
          })),
        },
      };
    }, repeatableRead);
  }

  deliver(actor: AuthContext, input: CreateDeliveryDto) {
    return this.write(async (tx) => {
      const companyId = actor.companyId;
      const row = await lockedReservation(tx, companyId, input.reservationId);
      if (row.entrega) throw new ConflictException('delivery-already-recorded');
      if (row.status !== 'CONFIRMADA')
        throw new ConflictException('handoff-reservation-ineligible');
      const count = new Map(
        input.items
          .filter(Boolean)
          .map((item) => [item.itemId.toLowerCase(), item.quantity]),
      );
      if (
        count.size !== input.items.length ||
        count.size !== row.itens.length ||
        row.itens.some((item) => count.get(item.id) !== item.quantidade)
      )
        throw new BadRequestException('handoff-incomplete-check');
      const at = time(input.effectiveAt, await databaseClock(tx));
      validateDeliveryTime(at, row);
      await validateCapacity(tx, companyId, row, at);
      const delivery = await tx.entrega.create({
        data: {
          empresaId: companyId,
          reservaId: row.id,
          registradoPorId: actor.userId,
          dataEntrega: at,
          responsavelRecebimento: input.receivedBy,
          observacoes: input.notes || null,
        },
        select: { id: true },
      });
      await tx.itemEntrega.createMany({
        data: row.itens.map((item) => ({
          empresaId: companyId,
          entregaId: delivery.id,
          itemReservaId: item.id,
          quantidadeEntregue: item.quantidade,
        })),
      });
      await tx.reserva.update({
        where: { empresaId: companyId, id: row.id },
        data: { status: 'EM_ANDAMENTO' },
      });
      return delivery;
    });
  }

  receive(actor: AuthContext, input: CreateReturnDto) {
    return this.write(async (tx) => {
      const companyId = actor.companyId;
      const row = await lockedReservation(tx, companyId, input.reservationId);
      if (row.devolucao) throw new ConflictException('return-already-recorded');
      if (!row.entrega) throw new ConflictException('return-requires-delivery');
      if (row.status !== 'EM_ANDAMENTO')
        throw new ConflictException('handoff-reservation-ineligible');
      const at = time(input.effectiveAt, await databaseClock(tx));
      if (at < row.entrega.dataEntrega)
        throw new ConflictException('return-before-delivery');
      const demand = handoffDemand(deliveredItems(row));
      if (
        input.items.length !== demand.size ||
        input.items.some(
          (item) =>
            !item ||
            BigInt(item.returned) + BigInt(item.lost) !==
              demand.get(item.equipmentId.toLowerCase())?.quantity ||
            item.damaged > item.returned,
        )
      )
        throw new BadRequestException('handoff-incomplete-check');
      if (
        input.items.some(
          (item) =>
            (item.damaged > 0 && !item.damageDescription?.trim()) ||
            (item.lost > 0 && !item.lossDescription?.trim()),
        )
      )
        throw new BadRequestException('return-description-required');
      const equipment = await readEquipment(
        tx,
        companyId,
        [...demand.keys()],
        true,
      );
      const now = await databaseClock(tx);
      await validatePastCapacity(
        tx,
        companyId,
        equipment,
        demand,
        at,
        now,
        now,
        row.id,
        false,
      );
      const returned = await tx.devolucao.create({
        data: {
          empresaId: companyId,
          reservaId: row.id,
          registradoPorId: actor.userId,
          dataDevolucao: at,
          observacoes: input.notes || null,
        },
        select: { id: true },
      });
      await tx.itemDevolucao.createMany({
        data: input.items.map((item) => ({
          empresaId: companyId,
          devolucaoId: returned.id,
          equipamentoId: item.equipmentId,
          quantidadeDevolvida: item.returned,
          quantidadeAvariada: item.damaged,
          quantidadePerdida: item.lost,
          descricaoAvaria: item.damageDescription || null,
          descricaoPerda: item.lossDescription || null,
        })),
      });
      await recordReturnIncidents(
        tx,
        actor,
        row.id,
        returned.id,
        at,
        row.dataFim,
        input.reconciliation ?? [],
      );
      await tx.reserva.update({
        where: { empresaId: companyId, id: row.id },
        data: { status: 'FINALIZADA' },
      });
      return returned;
    });
  }

  update(
    actor: AuthContext,
    kind: HandoffKind,
    id: string,
    input: UpdateDeliveryDto | HandoffUpdate,
  ) {
    return this.write(async (tx) => {
      const empresaId = actor.companyId;
      const record =
        kind === 'delivery'
          ? await tx.entrega.findUnique({
              where: { empresaId, id },
              select: { reservaId: true },
            })
          : await tx.devolucao.findUnique({
              where: { empresaId, id },
              select: { reservaId: true },
            });
      if (!record) throw new NotFoundException();
      const row = await lockedReservation(tx, empresaId, record.reservaId);
      const at =
        input.effectiveAt === undefined
          ? undefined
          : time(input.effectiveAt, await databaseClock(tx));
      const notes = input.notes === undefined ? undefined : input.notes || null;
      if (kind === 'delivery') {
        if (at && at.getTime() !== row.entrega?.dataEntrega.getTime()) {
          validateDeliveryTime(at, row);
          await validateCapacity(tx, empresaId, row, at);
        }
        await tx.entrega.update({
          where: { empresaId, id },
          data: {
            dataEntrega: at,
            observacoes: notes,
            responsavelRecebimento:
              'receivedBy' in input ? input.receivedBy : undefined,
          },
        });
        return;
      }
      let incidents:
        Awaited<ReturnType<typeof verifyReturnCorrection>> | undefined;
      if (
        at &&
        row.entrega &&
        row.devolucao &&
        at.getTime() !== row.devolucao.dataDevolucao.getTime()
      ) {
        if (at < row.entrega.dataEntrega)
          throw new ConflictException('return-before-delivery');
        const demand = handoffDemand(deliveredItems(row));
        const equipment = await readEquipment(
          tx,
          empresaId,
          [...demand.keys()],
          true,
        );
        const previous = row.devolucao.dataDevolucao;
        const increasesOccupation = at > previous;
        incidents = await verifyReturnCorrection(
          tx,
          empresaId,
          row.id,
          at,
          row.dataFim,
        );
        await validatePastCapacity(
          tx,
          empresaId,
          equipment,
          demand,
          increasesOccupation ? previous : at,
          increasesOccupation ? at : previous,
          await databaseClock(tx),
          row.id,
          increasesOccupation,
        );
      }
      await tx.devolucao.update({
        where: { empresaId, id },
        data: { dataDevolucao: at, observacoes: notes },
      });
      if (at && incidents)
        await applyReturnCorrection(
          tx,
          actor,
          row.id,
          at,
          row.dataFim,
          incidents,
        );
    });
  }

  private async write<T>(operation: (tx: Tx) => Promise<T>) {
    try {
      return await this.db.$transaction(operation, readCommitted);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2028'].includes(error.code)
      )
        throw new ConflictException('handoff-concurrent-change');
      throw error;
    }
  }
}
