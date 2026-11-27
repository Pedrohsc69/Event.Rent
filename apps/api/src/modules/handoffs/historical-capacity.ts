import { ConflictException } from '@nestjs/common';
import { ReservationConflict } from '../../common/filters/reservation-conflict.exception';
import type { Prisma } from '../../generated/prisma/client';
import {
  displayQuantity,
  operationalWindows,
  type Equipment,
  type Occupation,
} from '../reservations/availability';

type Movement = { date: Date; delta: bigint };

export function minimumRemaining(
  stock: bigint,
  windows: Occupation[],
  movements: Movement[],
  start: Date,
  end: Date,
) {
  const events = new Map<number, bigint>();
  const add = (at: number, delta: bigint) =>
    events.set(at, (events.get(at) ?? 0n) + delta);
  const from = start.getTime(),
    until = end.getTime();
  for (const move of movements) {
    const at = move.date.getTime();
    if (at > from && at < until) add(at, move.delta);
  }
  for (const row of windows) {
    const a = Math.max(row.start.getTime(), from),
      b = Math.min(row.end.getTime(), until);
    if (a >= b) continue;
    add(a, -row.quantity);
    if (b < until) add(b, row.quantity);
  }
  let remaining = stock;
  let minimum: bigint | undefined;
  add(from, 0n);
  for (const at of [...events.keys()].sort((a, b) => a - b)) {
    remaining += events.get(at)!;
    if (minimum === undefined || remaining < minimum) minimum = remaining;
  }
  return minimum ?? stock;
}

export async function validatePastCapacity(
  tx: Prisma.TransactionClient,
  companyId: string,
  rows: Equipment[],
  demand: Map<string, { quantity: bigint }>,
  start: Date,
  end: Date,
  now: Date,
  reservationId: string | undefined,
  requireCapacity = true,
) {
  if (end <= start) return;
  const ids = rows.map((row) => row.id);
  const equipment = await tx.equipamento.findMany({
    where: { empresaId: companyId, id: { in: ids } },
    select: { id: true, criadoEm: true },
  });
  const movement = await tx.movimentacaoEstoque.findMany({
    where: { empresaId: companyId, equipamentoId: { in: ids } },
    select: {
      equipamentoId: true,
      criadoEm: true,
      quantidade: true,
      tipo: true,
      ocorrenciaId: true,
      regularizacao: {
        select: {
          tipo: true,
          quantidade: true,
          dataRegularizacao: true,
          ocorrenciaId: true,
        },
      },
    },
    orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
  });
  const windows = await operationalWindows(
    tx,
    companyId,
    ids,
    start,
    end,
    now,
    'history',
    reservationId,
  );
  const short = [];
  for (const row of rows) {
    const created = equipment.find((item) => item.id === row.id)?.criadoEm;
    if (!created || created > start)
      throw new ConflictException('handoff-history-unavailable');
    const equipmentMovements = movement.filter(
      (move) => move.equipamentoId === row.id,
    );
    if (
      equipmentMovements.some((move) => {
        const reg = move.regularizacao;
        return reg
          ? move.tipo !== 'BAIXA' ||
              reg.tipo !== 'BAIXA_DEFINITIVA' ||
              reg.quantidade !== move.quantidade ||
              reg.ocorrenciaId !== move.ocorrenciaId ||
              reg.dataRegularizacao.getTime() !== move.criadoEm.getTime()
          : move.ocorrenciaId !== null;
      })
    )
      throw new ConflictException('handoff-history-unavailable');
    const signed = equipmentMovements.map((move) => ({
      date: move.criadoEm,
      delta: BigInt(move.tipo === 'BAIXA' ? -move.quantidade : move.quantidade),
    }));
    const totalAt = (instant: Date) =>
      signed.reduce(
        (sum, move) => (move.date <= instant ? sum + move.delta : sum),
        0n,
      );
    if (
      totalAt(now) !== BigInt(row.stock) ||
      signed.some((move) => move.date < created || move.date > now) ||
      minimumRemaining(
        totalAt(created),
        [],
        signed,
        created,
        new Date(now.getTime() + 1),
      ) < 0n
    )
      throw new ConflictException('handoff-history-unavailable');
    const remaining = minimumRemaining(
      totalAt(start),
      windows.filter((w) => w.id === row.id),
      signed,
      start,
      end,
    );
    const requested = demand.get(row.id)?.quantity ?? 0n;
    if (requireCapacity && remaining < requested)
      short.push({
        equipmentId: row.id,
        equipmentName: row.name,
        shortageQuantity: displayQuantity(
          requested - (remaining < 0n ? 0n : remaining),
        ),
      });
  }
  if (short.length)
    throw new ReservationConflict('handoff-historical-conflict', {
      equipment: short,
    });
}
