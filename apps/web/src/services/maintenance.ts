import type {
  MaintenanceDetailsResult,
  MaintenanceQuery,
  MaintenanceResult,
  MaintenanceRow,
} from './maintenance-types';
import {
  operationRef,
  operationalStatus,
  type Maintenance,
  type MaintenanceDetail,
} from './operations-types';
import { readOperationDetail, readOperationList } from './operations';
const statuses = ['EM_ANDAMENTO', 'CONCLUIDA'] as const;
function display(record: Maintenance): MaintenanceRow {
  return {
    key: record.id,
    number: operationRef(record.id),
    equipment: { name: record.equipment.nome },
    registeredAt: record.startAt,
    situation: {
      label: operationalStatus[record.status],
      tone: record.status === 'CONCLUIDA' ? 'completed' : 'inProgress',
    },
    viewId: record.id,
  };
}
export async function readMaintenance(
  query: MaintenanceQuery,
): Promise<MaintenanceResult> {
  const result = await readOperationList<Maintenance>('maintenance', query);
  if (result.status !== 'ready')
    return { status: result.status === 'conflict' ? 'error' : result.status };
  const completed = result.counts.CONCLUIDA ?? 0,
    inProgress = result.counts.EM_ANDAMENTO ?? 0;
  return {
    ...result,
    rows: result.rows.map(display),
    metrics: {
      counts: { completed, inProgress },
      denominator: {
        count: completed + inProgress,
        label: 'do total de manutenções',
      },
    },
    filters: {
      search: {
        placeholder: 'Buscar por manutenção, equipamento ou descrição…',
      },
      situations: statuses.map((value) => ({
        value,
        label: operationalStatus[value],
      })),
      period: { description: 'Período da data de início da manutenção.' },
    },
  };
}
export async function readMaintenanceDetails(
  id: string,
): Promise<MaintenanceDetailsResult> {
  const result = await readOperationDetail<MaintenanceDetail>(
    'maintenance',
    id,
  );
  if (result.status !== 'ready')
    return { status: result.status === 'conflict' ? 'error' : result.status };
  const row = result.details;
  return {
    status: 'ready',
    details: {
      record: display(row),
      operational: row,
      problem: row.description,
      completedAt: row.completedAt ?? undefined,
      reservationNumber: row.reservationId
        ? operationRef(row.reservationId)
        : undefined,
      costs:
        row.costCents === null
          ? undefined
          : [{ label: 'Custo efetivo', amountCents: row.costCents }],
      incident: row.incidentId
        ? { number: operationRef(row.incidentId) }
        : undefined,
      availabilityLabel:
        row.status === 'EM_ANDAMENTO'
          ? 'Unidades em manutenção e indisponíveis.'
          : row.pending > 0
            ? 'Unidades irrecuperáveis permanecem indisponíveis.'
            : 'Tratamento concluído.',
      notes: row.notes ?? undefined,
    },
  };
}
