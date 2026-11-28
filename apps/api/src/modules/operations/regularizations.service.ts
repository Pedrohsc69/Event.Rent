import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { PrismaService } from '../../prisma/prisma.service';
import { databaseClock } from '../../prisma/database-clock';
import { readEquipment } from '../reservations/availability';
import type { QuantityReason, RecoverLoss } from './operations.dto';
import {
  conflict,
  confirmed,
  found,
  lockIncident,
  mutate,
  requireWriteOffAccess,
  type Tx,
} from './operations.store';

export const treatment = {
  manutencoes: {
    select: {
      quantidade: true,
      status: true,
      quantidadeRecuperada: true,
      quantidadeIrrecuperavel: true,
    },
  },
  regularizacoes: { select: { quantidade: true, tipo: true } },
} as const;
type Treatment = {
  tipo: string;
  quantidadeAfetada: number | null;
  manutencoes: {
    quantidade: number;
    status: string;
    quantidadeRecuperada: number | null;
    quantidadeIrrecuperavel: number | null;
  }[];
  regularizacoes: { quantidade: number; tipo: string }[];
};

export function treatmentBalance(record: Treatment) {
  const original = record.quantidadeAfetada ?? 0;
  const amount = (kind: string) =>
    record.regularizacoes.reduce(
      (sum, row) => sum + (row.tipo === kind ? row.quantidade : 0),
      0,
    );
  const recovered = amount(record.tipo === 'AVARIA' ? 'REPARO' : 'RECUPERACAO');
  const transferred = amount('TRANSFERENCIA_AVARIA');
  const writtenOff = amount('BAIXA_DEFINITIVA');
  const pending = original - recovered - transferred - writtenOff;
  const awaiting =
    record.tipo === 'AVARIA'
      ? original -
        record.manutencoes.reduce((sum, row) => sum + row.quantidade, 0)
      : 0;
  const maintenance = record.manutencoes.reduce(
    (sum, row) => sum + (row.status === 'EM_ANDAMENTO' ? row.quantidade : 0),
    0,
  );
  const unrecoverable =
    record.manutencoes.reduce(
      (sum, row) => sum + (row.quantidadeIrrecuperavel ?? 0),
      0,
    ) - (record.tipo === 'AVARIA' ? writtenOff : 0);
  if (pending < 0 || awaiting < 0 || unrecoverable < 0)
    conflict('operational-history-conflict');
  return {
    original,
    pending,
    awaiting,
    maintenance,
    unrecoverable,
    recovered,
    transferred,
    writtenOff,
  };
}

export async function incidentBalance(tx: Tx, empresaId: string, id: string) {
  return treatmentBalance(
    found(
      await tx.ocorrencia.findUnique({
        where: { empresaId, id },
        include: treatment,
      }),
    ),
  );
}

export async function updateTreatment(
  tx: Tx,
  actor: AuthContext,
  id: string,
  at: Date,
) {
  const empresaId = actor.companyId;
  const { pending } = await incidentBalance(tx, empresaId, id);
  await tx.ocorrencia.update({
    where: { empresaId, id },
    data:
      pending === 0
        ? { status: 'RESOLVIDA', resolvidoEm: at, resolvidoPorId: actor.userId }
        : { status: 'EM_TRATAMENTO' },
  });
}

export async function lockMaintenance(tx: Tx, empresaId: string, id: string) {
  const source = found(
    await tx.manutencao.findUnique({
      where: { empresaId, id },
      select: { ocorrenciaId: true, equipamentoId: true },
    }),
  );
  if (source.ocorrenciaId)
    await lockIncident(tx, empresaId, source.ocorrenciaId);
  const [equipment] = await readEquipment(
    tx,
    empresaId,
    [source.equipamentoId],
    true,
  );
  const maintenance = found(
    await tx.manutencao.findUnique({
      where: { empresaId, id },
      include: {
        regularizacoes: {
          where: { tipo: 'BAIXA_DEFINITIVA' },
          select: { quantidade: true },
        },
      },
    }),
  );
  return { maintenance, equipment };
}

@Injectable()
export class RegularizationsService {
  constructor(private readonly db: PrismaService) {}

  recover(actor: AuthContext, id: string, input: RecoverLoss) {
    return mutate(this.db, async (tx) => {
      const empresaId = actor.companyId;
      const row = await lockIncident(tx, empresaId, id);
      confirmed(row);
      if (row.tipo !== 'PERDA' || !row.equipamentoId)
        return conflict('incident-loss-required');
      const equipamentoId = row.equipamentoId;
      await readEquipment(tx, empresaId, [equipamentoId], true);
      if (input.quantity > (await incidentBalance(tx, empresaId, id)).pending)
        conflict('incident-quantity-exceeded');
      const now = await databaseClock(tx);
      const target = input.damaged
        ? await tx.ocorrencia.create({
            data: {
              empresaId,
              reservaId: row.reservaId,
              equipamentoId,
              kitId: row.kitId,
              registradoPorId: actor.userId,
              tipo: 'AVARIA',
              origem: 'RECUPERACAO_COM_AVARIA',
              status: 'PENDENTE',
              quantidadeAfetada: input.quantity,
              descricao: input.damageDescription!,
              confirmadoEm: now,
            },
            select: { id: true },
          })
        : undefined;
      const result = await tx.regularizacaoOcorrencia.create({
        data: {
          empresaId,
          ocorrenciaId: id,
          ocorrenciaDestinoId: target?.id,
          registradoPorId: actor.userId,
          tipo: target ? 'TRANSFERENCIA_AVARIA' : 'RECUPERACAO',
          quantidade: input.quantity,
          justificativa: input.reason,
          dataRegularizacao: now,
        },
        select: { id: true },
      });
      await updateTreatment(tx, actor, id, now);
      return { ...result, incidentId: id, destinationId: target?.id };
    });
  }

  writeOff(
    actor: AuthContext,
    kind: 'incident' | 'maintenance',
    id: string,
    input: QuantityReason,
  ) {
    requireWriteOffAccess(actor);
    return mutate(this.db, async (tx) => {
      const empresaId = actor.companyId;
      let source;
      if (kind === 'incident') {
        const row = await lockIncident(tx, empresaId, id);
        confirmed(row);
        if (row.tipo !== 'PERDA' || !row.equipamentoId)
          return conflict('incident-loss-required');
        const [equipment] = await readEquipment(
          tx,
          empresaId,
          [row.equipamentoId],
          true,
        );
        source = {
          equipment,
          incidentId: id,
          pending: (await incidentBalance(tx, empresaId, id)).pending,
        };
      } else {
        const { maintenance, equipment } = await lockMaintenance(
          tx,
          empresaId,
          id,
        );
        if (maintenance.status !== 'CONCLUIDA')
          return conflict('maintenance-not-completed');
        const used = maintenance.regularizacoes.reduce(
          (sum, reg) => sum + reg.quantidade,
          0,
        );
        source = {
          equipment,
          incidentId: maintenance.ocorrenciaId,
          pending: (maintenance.quantidadeIrrecuperavel ?? 0) - used,
        };
      }
      if (input.quantity > source.pending)
        conflict('write-off-quantity-exceeded');
      if (input.quantity > source.equipment.stock)
        conflict('insufficient-stock');
      await tx.equipamento.update({
        where: { empresaId, id: source.equipment.id },
        data: { quantidadeTotal: { decrement: input.quantity } },
      });
      const now = await databaseClock(tx);
      const movement = await tx.movimentacaoEstoque.create({
        data: {
          empresaId,
          equipamentoId: source.equipment.id,
          ocorrenciaId: source.incidentId,
          registradoPorId: actor.userId,
          tipo: 'BAIXA',
          quantidade: input.quantity,
          motivo: input.reason,
          criadoEm: now,
        },
        select: { id: true },
      });
      const record = await tx.regularizacaoOcorrencia.create({
        data: {
          empresaId,
          ocorrenciaId: source.incidentId,
          manutencaoId: kind === 'maintenance' ? id : null,
          movimentacaoEstoqueId: movement.id,
          registradoPorId: actor.userId,
          tipo: 'BAIXA_DEFINITIVA',
          quantidade: input.quantity,
          justificativa: input.reason,
          dataRegularizacao: now,
        },
        select: { id: true },
      });
      if (source.incidentId)
        await updateTreatment(tx, actor, source.incidentId, now);
      return {
        ...record,
        movementId: movement.id,
        equipmentId: source.equipment.id,
      };
    });
  }
}
