import {
  displayQuantity,
  operationalWindows,
  peakCommitted,
} from '../reservations/availability';
import type { Tx } from './operations.store';

export async function affectedReservations(
  tx: Tx,
  empresaId: string,
  equipment: { id: string; quantidadeTotal: number },
  now = new Date(),
) {
  const future = await tx.reserva.findMany({
    where: {
      empresaId,
      status: 'CONFIRMADA',
      dataFim: { gt: now },
      itens: {
        some: {
          OR: [
            { equipamentoId: equipment.id },
            { componentes: { some: { equipamentoId: equipment.id } } },
          ],
        },
      },
    },
    select: {
      id: true,
      dataInicio: true,
      dataFim: true,
      orcamento: { select: { evento: { select: { nome: true } } } },
    },
    orderBy: [{ dataInicio: 'asc' }, { id: 'asc' }],
  });
  if (!future.length) return [];
  const end = future.reduce(
    (last, row) => (row.dataFim > last ? row.dataFim : last),
    now,
  );
  const windows = await operationalWindows(
    tx,
    empresaId,
    [equipment.id],
    now,
    end,
    now,
    'forecast',
  );
  const stock = BigInt(equipment.quantidadeTotal);
  return future.flatMap((row) => {
    const peak = peakCommitted(
      windows,
      row.dataInicio > now ? row.dataInicio : now,
      row.dataFim,
    );
    return peak > stock
      ? [
          {
            id: row.id,
            name: row.orcamento.evento.nome,
            shortage: displayQuantity(peak - stock),
          },
        ]
      : [];
  });
}
