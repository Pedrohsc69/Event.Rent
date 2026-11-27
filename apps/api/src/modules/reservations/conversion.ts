import { Prisma } from '../../generated/prisma/client';
import { toCents } from '../quotes/quote-calculations';
import type { StoredQuote } from '../quotes/quote-presentation';
import {
  displayQuantity,
  equipmentAvailability,
  equipmentPeaks,
  kitCapacity,
  readEquipment,
  uuidList,
} from './availability';

type Tx = Prisma.TransactionClient;

export async function inspectConversion(
  tx: Tx,
  companyId: string,
  quote: StoredQuote,
  lock: boolean,
) {
  const blockers: { code: string; entityId?: string; entityName?: string }[] =
    [];
  if (quote.reserva) blockers.push({ code: 'quote-already-reserved' });
  if (quote.status !== 'APROVADO')
    blockers.push({ code: 'quote-not-approved' });
  const [client] = await tx.$queryRaw<{ status: string }[]>`
    SELECT status FROM clientes WHERE empresa_id = ${companyId}::uuid AND id = ${quote.clienteId}::uuid
    ${lock ? Prisma.sql`FOR SHARE` : Prisma.empty}
  `;
  const [event] = await tx.$queryRaw<
    { status: string; clientId: string; start: Date; end: Date }[]
  >`
    SELECT status, cliente_id AS "clientId", data_inicio AS start, data_fim AS end FROM eventos
    WHERE empresa_id = ${companyId}::uuid AND id = ${quote.eventoId}::uuid
    ${lock ? Prisma.sql`FOR SHARE` : Prisma.empty}
  `;
  if (client?.status !== 'ATIVO')
    blockers.push({
      code: 'reservation-inactive-entity',
      entityId: quote.clienteId,
      entityName: quote.cliente.nome,
    });
  if (event?.status !== 'ATIVO')
    blockers.push({
      code: 'reservation-inactive-entity',
      entityId: quote.eventoId,
      entityName: quote.evento.nome,
    });
  const start = quote.dataInicioLocacao;
  const end = quote.dataFimLocacao;
  if (
    !event ||
    event.clientId !== quote.clienteId ||
    start > event.start ||
    end < event.end
  )
    blockers.push({ code: 'quote-event-period-mismatch' });

  const demand = new Map<string, bigint>();
  const kits = new Map<string, string>();
  let valid =
    quote.itens.length > 0 &&
    end > start &&
    quote.numeroDiarias ===
      Math.ceil((end.getTime() - start.getTime()) / 86400000);
  let total = 0n;
  for (const item of quote.itens) {
    const requested = BigInt(item.quantidade);
    const add = (id: string, count: bigint) =>
      demand.set(id, (demand.get(id) ?? 0n) + count * requested);
    if (item.kitId) {
      kits.set(item.kitId, item.descricaoItem);
      if (!item.componentes.length) valid = false;
      for (const c of item.componentes)
        add(c.equipamentoId, BigInt(c.quantidadePorKit));
    } else if (item.equipamentoId) {
      if (item.componentes.length) valid = false;
      add(item.equipamentoId, 1n);
    } else valid = false;
    const subtotal = BigInt(toCents(item.valorTotal));
    if (
      item.numeroDiarias !== quote.numeroDiarias ||
      subtotal !==
        requested *
          BigInt(item.numeroDiarias) *
          BigInt(toCents(item.valorDiaria))
    )
      valid = false;
    total += subtotal;
  }
  if (!valid || total !== BigInt(toCents(quote.valorTotal)))
    blockers.push({ code: 'reservation-invalid-snapshot' });

  const kitStatuses = kits.size
    ? await tx.$queryRaw<{ id: string; status: string }[]>`
    SELECT id, status FROM kits WHERE empresa_id = ${companyId}::uuid AND id IN (${uuidList([...kits.keys()])})
    ORDER BY id ${lock ? Prisma.sql`FOR SHARE` : Prisma.empty}
  `
    : [];
  for (const kit of kitStatuses) {
    if (kit.status !== 'ATIVO')
      blockers.push({
        code: 'reservation-inactive-entity',
        entityId: kit.id,
        entityName: kits.get(kit.id),
      });
  }
  const ids = [...demand.keys()];
  const rows = await readEquipment(tx, companyId, ids, lock);
  for (const row of rows) {
    if (row.status !== 'ATIVO')
      blockers.push({
        code: 'reservation-inactive-entity',
        entityId: row.id,
        entityName: row.name,
      });
  }
  const peaks = await equipmentPeaks(tx, companyId, ids, start, end);
  const checkedAt = new Date();
  if (start <= checkedAt)
    blockers.push({ code: 'quote-rental-period-started' });
  const equipment = rows.map((row) =>
    equipmentAvailability(row, peaks.get(row.id) ?? 0n, demand.get(row.id)),
  );
  const remaining = new Map(
    equipment.map((row) => [row.equipmentId, BigInt(row.availableQuantity)]),
  );
  const kitOptions = quote.itens
    .filter((item) => item.kitId)
    .map((item) => ({
      itemId: item.id,
      name: item.descricaoItem,
      isolatedCapacity: displayQuantity(
        kitCapacity(
          item.componentes.map((c) => ({
            available: remaining.get(c.equipamentoId) ?? 0n,
            perKit: c.quantidadePorKit,
          })),
        ),
      ),
    }));
  const available =
    equipment.length > 0 && equipment.every((row) => row.sufficient);
  return {
    available,
    canConvert: available && !blockers.length,
    checkedAt,
    rentalStart: start,
    rentalEnd: end,
    equipment,
    kitOptions,
    blockers,
    reservationId: quote.reserva?.id,
  };
}
