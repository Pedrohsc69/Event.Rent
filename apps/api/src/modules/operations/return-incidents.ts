import { ConflictException } from '@nestjs/common';
import type { TipoOcorrencia } from '../../generated/prisma/client';
import type { AuthContext } from '../../common/types/auth-context';
import type { ReconciliationDecision } from './operations.dto';
import type { Tx } from './operations.store';

const delayDescription = 'Devolução após o término contratado.';
type Item = {
  id: string;
  equipamentoId: string;
  quantidadeAvariada: number;
  quantidadePerdida: number;
  descricaoAvaria: string | null;
  descricaoPerda: string | null;
};
type Observation = {
  tipo: TipoOcorrencia;
  equipamentoId: string | null;
  itemDevolucaoId: string | null;
  quantidadeAfetada: number | null;
  descricao: string;
};
type Preliminary = {
  id: string;
  tipo: TipoOcorrencia;
  equipamentoId: string | null;
  quantidadeAfetada: number | null;
};
const key = (item: Pick<Observation, 'tipo' | 'equipamentoId'>) =>
  item.tipo + '/' + (item.equipamentoId ?? '');

export function observations(items: Item[], late: boolean): Observation[] {
  const result: Observation[] = late
    ? [
        {
          tipo: 'ATRASO',
          equipamentoId: null,
          itemDevolucaoId: null,
          quantidadeAfetada: null,
          descricao: delayDescription,
        },
      ]
    : [];
  for (const item of items) {
    for (const [tipo, quantidadeAfetada, descricao] of [
      ['AVARIA', item.quantidadeAvariada, item.descricaoAvaria],
      ['PERDA', item.quantidadePerdida, item.descricaoPerda],
    ] as const) {
      if (quantidadeAfetada > 0 && descricao)
        result.push({
          tipo,
          equipamentoId: item.equipamentoId,
          itemDevolucaoId: item.id,
          quantidadeAfetada,
          descricao,
        });
    }
  }
  return result;
}

export function reconciliationPlan(
  reported: Preliminary[],
  actual: Observation[],
  decisions: ReconciliationDecision[],
) {
  const byKey = new Map(actual.map((item) => [key(item), item]));
  const groups = new Map<string, Preliminary[]>();
  for (const item of reported) {
    const id = key(item);
    groups.set(id, [...(groups.get(id) ?? []), item]);
  }
  const explicit = new Map(
    decisions
      .filter(Boolean)
      .map((item) => [item.incidentId.toLowerCase(), item]),
  );
  const invalid = () => {
    throw new ConflictException('incident-reconciliation-required');
  };
  if (
    explicit.size !== decisions.length ||
    [...explicit.keys()].some((id) => !reported.some((item) => item.id === id))
  )
    invalid();
  const confirm = new Map<string, Observation>();
  const discard = new Map<string, string>();
  for (const [group, items] of groups) {
    const observed = byKey.get(group);
    const automatic =
      items.length === 1 &&
      observed?.quantidadeAfetada === items[0].quantidadeAfetada
        ? observed
        : undefined;
    let selected = false;
    for (const item of items) {
      const decision = explicit.get(item.id);
      if (automatic && !decision) {
        confirm.set(item.id, automatic);
        continue;
      }
      if (
        decision?.decision === 'confirm' &&
        !selected &&
        observed &&
        observed.quantidadeAfetada === item.quantidadeAfetada
      ) {
        confirm.set(item.id, observed);
        selected = true;
      } else if (
        !automatic &&
        decision?.decision === 'discard' &&
        decision.reason?.trim()
      ) {
        discard.set(item.id, decision.reason.trim());
      } else invalid();
    }
    if (automatic || selected) byKey.delete(group);
  }
  return { confirm, discard, create: [...byKey.values()] };
}

export function preliminaryIncidents(
  tx: Tx,
  empresaId: string,
  reservaId: string,
) {
  return tx.ocorrencia.findMany({
    where: {
      empresaId,
      reservaId,
      status: 'PENDENTE',
      origem: 'PRELIMINAR',
      confirmadoEm: null,
    },
    orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      tipo: true,
      equipamentoId: true,
      quantidadeAfetada: true,
      descricao: true,
    },
  });
}

export async function recordReturnIncidents(
  tx: Tx,
  actor: AuthContext,
  reservaId: string,
  devolucaoId: string,
  effective: Date,
  deadline: Date,
  decisions: ReconciliationDecision[],
) {
  const empresaId = actor.companyId;
  const items = await tx.itemDevolucao.findMany({
    where: { empresaId, devolucaoId },
    orderBy: { equipamentoId: 'asc' },
  });
  const reported = await preliminaryIncidents(tx, empresaId, reservaId);
  const plan = reconciliationPlan(
    reported,
    observations(items, effective > deadline),
    decisions,
  );
  for (const [id, observed] of plan.confirm)
    await tx.ocorrencia.update({
      where: { empresaId, id },
      data: {
        confirmadoEm: effective,
        itemDevolucaoId: observed.itemDevolucaoId,
      },
    });
  for (const [id, reason] of plan.discard)
    await tx.ocorrencia.update({
      where: { empresaId, id },
      data: { status: 'DESCARTADA', justificativaDescarte: reason },
    });
  if (plan.create.length)
    await tx.ocorrencia.createMany({
      data: plan.create.map((item) => ({
        ...item,
        empresaId,
        reservaId,
        registradoPorId: actor.userId,
        confirmadoEm: effective,
        origem: 'VISTORIA',
        status: 'PENDENTE',
      })),
    });
}

export async function verifyReturnCorrection(
  tx: Tx,
  empresaId: string,
  reservaId: string,
  date: Date,
  deadline: Date,
) {
  const incidents = await tx.ocorrencia.findMany({
    where: {
      empresaId,
      reservaId,
      confirmadoEm: { not: null },
      origem: { not: 'RECUPERACAO_COM_AVARIA' },
    },
    include: {
      manutencoes: { select: { dataInicio: true } },
      regularizacoes: { select: { dataRegularizacao: true } },
      cobrancas: { select: { criadoEm: true } },
    },
  });
  if (
    incidents.some(
      (item) =>
        (item.tipo === 'ATRASO' && date <= deadline) ||
        (item.resolvidoEm && date > item.resolvidoEm) ||
        item.manutencoes.some((row) => date > row.dataInicio) ||
        item.regularizacoes.some((row) => date > row.dataRegularizacao) ||
        item.cobrancas.some((row) => date > row.criadoEm),
    )
  )
    throw new ConflictException('operational-history-conflict');
  return incidents;
}

export async function applyReturnCorrection(
  tx: Tx,
  actor: AuthContext,
  reservaId: string,
  date: Date,
  deadline: Date,
  incidents: Awaited<ReturnType<typeof verifyReturnCorrection>>,
) {
  const empresaId = actor.companyId;
  await tx.ocorrencia.updateMany({
    where: { empresaId, id: { in: incidents.map((item) => item.id) } },
    data: { confirmadoEm: date },
  });
  if (date > deadline && !incidents.some((item) => item.tipo === 'ATRASO'))
    await tx.ocorrencia.create({
      data: {
        empresaId,
        reservaId,
        tipo: 'ATRASO',
        origem: 'VISTORIA',
        status: 'PENDENTE',
        confirmadoEm: date,
        registradoPorId: actor.userId,
        descricao: delayDescription,
      },
    });
}
