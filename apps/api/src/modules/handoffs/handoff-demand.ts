import { ConflictException } from '@nestjs/common';

type Item = {
  equipamentoId: string | null;
  quantidade: number;
  descricaoItem: string;
  componentes: {
    equipamentoId: string;
    quantidadePorKit: number;
    nomeEquipamento: string;
  }[];
};
export function handoffDemand(items: Item[]) {
  const demand = new Map<string, { name: string; quantity: bigint }>();
  const add = (id: string, name: string, quantity: bigint) => {
    const prior = demand.get(id);
    demand.set(id, {
      name: prior?.name ?? name,
      quantity: (prior?.quantity ?? 0n) + quantity,
    });
  };
  for (const item of items) {
    const count = BigInt(item.quantidade);
    if (item.equipamentoId) add(item.equipamentoId, item.descricaoItem, count);
    else {
      if (!item.componentes.length)
        throw new ConflictException('handoff-invalid-snapshot');
      for (const part of item.componentes)
        add(
          part.equipamentoId,
          part.nomeEquipamento,
          count * BigInt(part.quantidadePorKit),
        );
    }
  }
  if (!demand.size) throw new ConflictException('handoff-invalid-snapshot');
  return demand;
}
