import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';

type Tx = Prisma.TransactionClient;
export type Occupation = { start: Date; end: Date; quantity: bigint };
export type Equipment = {
  id: string;
  name: string;
  status: string;
  stock: number;
};
export const uuidList = (ids: string[]) =>
  Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));

export function peakCommitted(windows: Occupation[], start: Date, end?: Date) {
  const points = new Map<number, bigint>();
  const add = (time: number, delta: bigint) =>
    points.set(time, (points.get(time) ?? 0n) + delta);
  for (const window of windows) {
    const from = Math.max(start.getTime(), window.start.getTime());
    const until = Math.min(end?.getTime() ?? Infinity, window.end.getTime());
    if (from < until) {
      add(from, window.quantity);
      add(until, -window.quantity);
    }
  }
  let peak = 0n;
  let running = 0n;
  for (const time of [...points.keys()].sort((a, b) => a - b)) {
    running += points.get(time)!;
    if (running > peak) peak = running;
  }
  return peak;
}

export function kitCapacity(parts: { available: bigint; perKit: number }[]) {
  return (
    parts.reduce<bigint | undefined>((current, part) => {
      const capacity = part.available / BigInt(part.perKit);
      return current === undefined || capacity < current ? capacity : current;
    }, undefined) ?? 0n
  );
}

export const displayQuantity = (value: bigint) =>
  value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value.toString();

export async function readEquipment(
  tx: Tx,
  companyId: string,
  ids: string[],
  lock = false,
) {
  if (!ids.length) return [];
  const rows = await tx.$queryRaw<Equipment[]>`
    SELECT id, nome AS name, status, quantidade_total AS stock FROM equipamentos
    WHERE empresa_id = ${companyId}::uuid AND id IN (${uuidList(ids)})
    ORDER BY id ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}
  `;
  if (rows.length !== ids.length) throw new NotFoundException();
  return rows;
}

export type OperationalMode = 'forecast' | 'immediate' | 'history';
export type OperationalWindow = Occupation & {
  id: string;
  kind: 'scheduled' | keyof OperatingState;
};
type OperatingState = {
  external: bigint;
  damaged: bigint;
  lost: bigint;
  maintenance: bigint;
  unrecoverable: bigint;
};

export function nonRentalBlocks(state?: Partial<OperatingState>) {
  return (
    (state?.damaged ?? 0n) +
    (state?.lost ?? 0n) +
    (state?.maintenance ?? 0n) +
    (state?.unrecoverable ?? 0n)
  );
}

const openEnd = new Date(8640000000000000);

export async function operationalWindows(
  tx: Tx,
  companyId: string,
  ids: string[],
  start: Date,
  end: Date | undefined,
  now: Date,
  mode: OperationalMode,
  exclude?: string,
): Promise<OperationalWindow[]> {
  if (!ids.length) return [];
  const selected = uuidList(ids);
  const excluded = exclude
    ? Prisma.sql`AND r.id <> ${exclude}::uuid`
    : Prisma.empty;
  const windows =
    mode === 'history'
      ? Prisma.sql`
    SELECT id, 'scheduled' AS kind, greatest(data_inicio, criado_em) AS starts,
      least(data_fim, coalesce(data_entrega, data_fim),
        CASE WHEN status='CANCELADA' THEN atualizado_em ELSE data_fim END) AS ends, quantity
    FROM timeline
    UNION ALL
    SELECT id, 'external', data_entrega, coalesce(data_devolucao, ${now}), quantity
    FROM timeline WHERE data_entrega IS NOT NULL
  `
      : Prisma.sql`
    SELECT id, 'scheduled' AS kind, data_inicio AS starts, data_fim AS ends, quantity
    FROM timeline WHERE status='CONFIRMADA' AND ${mode !== 'immediate'}
    UNION ALL
    SELECT id, 'external', data_entrega,
      CASE WHEN ${mode !== 'forecast'} OR data_fim <= ${now} THEN NULL ELSE data_fim END, quantity
    FROM timeline WHERE status='EM_ANDAMENTO' AND data_entrega IS NOT NULL AND data_devolucao IS NULL
  `;
  const result = await tx.$queryRaw<
    {
      id: string;
      kind: OperationalWindow['kind'];
      start: Date;
      end: Date | null;
      quantity: string;
    }[]
  >`
    WITH demand AS (
      SELECT i.reserva_id, i.equipamento_id AS id, i.quantidade::bigint AS quantity
      FROM itens_reserva i WHERE i.empresa_id=${companyId}::uuid AND i.equipamento_id IN (${selected})
      UNION ALL
      SELECT i.reserva_id, c.equipamento_id, c.quantidade_por_kit::bigint * i.quantidade
      FROM componentes_item_reserva c JOIN itens_reserva i ON i.empresa_id=c.empresa_id AND i.id=c.item_reserva_id
      WHERE c.empresa_id=${companyId}::uuid AND c.equipamento_id IN (${selected})
    ), timeline AS (
      SELECT demand.id, demand.quantity, r.status, r.data_inicio, r.data_fim, r.criado_em, r.atualizado_em,
        e.data_entrega, d.data_devolucao
      FROM demand JOIN reservas r ON r.empresa_id=${companyId}::uuid AND r.id=demand.reserva_id
      LEFT JOIN entregas e ON e.empresa_id=r.empresa_id AND e.reserva_id=r.id
      LEFT JOIN devolucoes d ON d.empresa_id=r.empresa_id AND d.reserva_id=r.id
      WHERE true ${excluded}
    ), incidents AS (
      SELECT id, equipamento_id, tipo, quantidade_afetada, confirmado_em
      FROM ocorrencias o WHERE o.empresa_id=${companyId}::uuid
        AND o.equipamento_id IN (${selected}) AND o.confirmado_em IS NOT NULL
        ${exclude ? Prisma.sql`AND o.reserva_id <> ${exclude}::uuid` : Prisma.empty}
    ), maintenance AS (
      SELECT m.id, m.equipamento_id, m.ocorrencia_id, m.quantidade, m.data_inicio, m.data_conclusao, m.quantidade_irrecuperavel
      FROM manutencoes m LEFT JOIN ocorrencias o ON (m.empresa_id,m.ocorrencia_id)=(o.empresa_id,o.id)
      WHERE m.empresa_id=${companyId}::uuid AND m.equipamento_id IN (${selected})
        ${exclude ? Prisma.sql`AND o.reserva_id IS DISTINCT FROM ${exclude}::uuid` : Prisma.empty}
    ), occupancy AS (
      ${windows}
      UNION ALL
      SELECT i.equipamento_id, CASE i.tipo WHEN 'AVARIA' THEN 'damaged' ELSE 'lost' END,
        i.confirmado_em, NULL, i.quantidade_afetada::bigint FROM incidents i
      UNION ALL
      SELECT m.equipamento_id, 'damaged', m.data_inicio, NULL, -m.quantidade::bigint
      FROM maintenance m WHERE m.ocorrencia_id IS NOT NULL
      UNION ALL
      SELECT m.equipamento_id, 'maintenance', m.data_inicio, m.data_conclusao, m.quantidade::bigint FROM maintenance m
      UNION ALL
      SELECT m.equipamento_id, 'unrecoverable', m.data_conclusao, NULL, m.quantidade_irrecuperavel::bigint
      FROM maintenance m WHERE m.quantidade_irrecuperavel > 0
      UNION ALL
      SELECT i.equipamento_id, 'lost', r.data_regularizacao, NULL, -r.quantidade::bigint
      FROM regularizacoes_ocorrencia r JOIN incidents i ON r.ocorrencia_id=i.id
      WHERE r.empresa_id=${companyId}::uuid AND i.tipo='PERDA'
      UNION ALL
      SELECT m.equipamento_id, 'unrecoverable', r.data_regularizacao, NULL, -r.quantidade::bigint
      FROM regularizacoes_ocorrencia r JOIN maintenance m ON r.manutencao_id=m.id
      WHERE r.empresa_id=${companyId}::uuid AND r.tipo='BAIXA_DEFINITIVA'
    )
    SELECT id, kind, starts AS start, ends AS end, quantity::text
    FROM occupancy WHERE (ends IS NULL OR ends > ${start})
      ${end ? Prisma.sql`AND starts < ${end}` : Prisma.empty}
  `;
  return result.map((row) => ({
    ...row,
    end: row.end ?? openEnd,
    quantity: BigInt(row.quantity),
  }));
}

export function peaksFromWindows(
  windows: OperationalWindow[],
  start: Date,
  end?: Date,
) {
  const byEquipment = new Map<string, Occupation[]>();
  for (const window of windows) {
    const rows = byEquipment.get(window.id);
    if (rows) rows.push(window);
    else byEquipment.set(window.id, [window]);
  }
  return new Map(
    [...byEquipment].map(([id, rows]) => [id, peakCommitted(rows, start, end)]),
  );
}

export async function equipmentPeaks(
  tx: Tx,
  companyId: string,
  ids: string[],
  start: Date,
  end?: Date,
  mode: OperationalMode = 'forecast',
  now = new Date(),
  exclude?: string,
) {
  return peaksFromWindows(
    await operationalWindows(
      tx,
      companyId,
      ids,
      start,
      end,
      now,
      mode,
      exclude,
    ),
    start,
    end,
  );
}

export async function equipmentOperatingState(
  tx: Tx,
  companyId: string,
  ids: string[],
  now: Date,
  exclude?: string,
) {
  const windows = await operationalWindows(
    tx,
    companyId,
    ids,
    now,
    new Date(now.getTime() + 1),
    now,
    'immediate',
    exclude,
  );
  const states = new Map<string, OperatingState>();
  for (const row of windows) {
    const state = states.get(row.id) ?? {
      external: 0n,
      damaged: 0n,
      lost: 0n,
      maintenance: 0n,
      unrecoverable: 0n,
    };
    if (row.kind !== 'scheduled') state[row.kind] += row.quantity;
    states.set(row.id, state);
  }
  return states;
}

export function equipmentOperatingSummary(
  stock: number,
  active: boolean,
  state?: Partial<OperatingState>,
) {
  const external = state?.external ?? 0n,
    damaged = state?.damaged ?? 0n,
    lost = state?.lost ?? 0n;
  const available = BigInt(stock) - external - nonRentalBlocks(state);
  return {
    externalQuantity: displayQuantity(external),
    damagedQuantity: displayQuantity(damaged),
    lostQuantity: displayQuantity(lost),
    maintenanceQuantity: displayQuantity(state?.maintenance ?? 0n),
    unrecoverableQuantity: displayQuantity(state?.unrecoverable ?? 0n),
    immediateAvailable:
      active && available > 0n ? displayQuantity(available) : 0,
    immediateDeficit: available < 0n ? displayQuantity(-available) : 0,
  };
}

export function equipmentAvailability(
  row: Equipment,
  peak: bigint,
  requested = 0n,
) {
  const remainder = BigInt(row.stock) - peak;
  const available = remainder < 0n ? 0n : remainder;
  return {
    equipmentId: row.id,
    equipmentName: row.name,
    physicalStock: row.stock,
    operationalDeficit: displayQuantity(remainder < 0n ? -remainder : 0n),
    peakCommitted: displayQuantity(peak),
    availableQuantity: Number(available),
    requestedQuantity: displayQuantity(requested),
    shortageQuantity: displayQuantity(
      requested > available ? requested - available : 0n,
    ),
    sufficient: requested <= available,
  };
}
