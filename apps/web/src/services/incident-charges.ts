import type {
  ChargeRow,
  ControlDetailsResult,
  ControlQuery,
  ControlRecordsResult,
  ControlReference,
  IncidentRow,
} from './incident-charge-types';
import {
  incidentKinds,
  operationalStatus,
  operationRef,
  type Charge,
  type ChargeDetail,
  type Incident,
  type IncidentDetail,
} from './operations-types';
import { readOperationDetail, readOperationList } from './operations';
const kinds = Object.entries(incidentKinds).map(([value, item]) => ({
  value,
  label: item.label,
}));
const issueStates = [
  'PENDENTE',
  'EM_TRATAMENTO',
  'RESOLVIDA',
  'DESCARTADA',
] as const;
const chargeStates = ['ATIVA', 'CANCELADA'] as const;
const issueTone = {
  PENDENTE: 'amber',
  EM_TRATAMENTO: 'blue',
  RESOLVIDA: 'green',
  DESCARTADA: 'neutral',
} as const;
function toIncident(row: Incident): IncidentRow {
  return {
    key: row.id,
    number: operationRef(row.id),
    reservationNumber: operationRef(row.reservationId),
    clientName: row.client,
    viewReference: { tab: 'incidents', id: row.id },
    kind: incidentKinds[row.type],
    situation: {
      label: operationalStatus[row.status],
      tone: issueTone[row.status],
    },
    confirmation: row.confirmedAt
      ? 'Confirmada'
      : row.status === 'DESCARTADA'
        ? 'Relato descartado'
        : 'Preliminar',
    item: row.equipment
      ? {
          name: row.equipment.nome,
          reference: row.kit?.nome,
          quantity: row.quantity ?? undefined,
        }
      : undefined,
  };
}
function toCharge(row: Charge): ChargeRow {
  return {
    key: row.id,
    number: operationRef(row.id),
    reservationNumber: operationRef(row.reservationId),
    clientName: row.client,
    viewReference: { tab: 'charges', id: row.id },
    reason: incidentKinds[row.incidentType],
    amountCents: row.valueCents,
    situation: {
      label: operationalStatus[row.status],
      tone: row.status === 'ATIVA' ? 'blue' : 'neutral',
    },
    incident: {
      number: operationRef(row.incidentId),
      viewReference: { tab: 'incidents', id: row.incidentId },
    },
  };
}
export async function readIncidents(
  query: ControlQuery,
): Promise<ControlRecordsResult<IncidentRow>> {
  const result = await readOperationList<Incident>('incidents', query);
  if (result.status !== 'ready')
    return { status: result.status === 'conflict' ? 'error' : result.status };
  return {
    ...result,
    rows: result.rows.map(toIncident),
    counts: {
      total: Object.values(result.counts).reduce((a, b) => a + b, 0),
      damage: result.typeCounts?.AVARIA ?? 0,
      delay: result.typeCounts?.ATRASO ?? 0,
      loss: result.typeCounts?.PERDA ?? 0,
      pending: result.counts.PENDENTE ?? 0,
      inProgress: result.counts.EM_TRATAMENTO ?? 0,
      resolved: result.counts.RESOLVIDA ?? 0,
      discarded: result.counts.DESCARTADA ?? 0,
    },
    filters: {
      search: {
        placeholder: 'Buscar por número, cliente, equipamento ou descrição…',
      },
      kinds,
      situations: issueStates.map((value) => ({
        value,
        label: operationalStatus[value],
      })),
    },
  };
}
export async function readCharges(
  query: ControlQuery,
): Promise<ControlRecordsResult<ChargeRow>> {
  const result = await readOperationList<Charge>('additional-charges', query);
  if (result.status !== 'ready')
    return { status: result.status === 'conflict' ? 'error' : result.status };
  return {
    ...result,
    rows: result.rows.map(toCharge),
    counts: {
      total: Object.values(result.counts).reduce((a, b) => a + b, 0),
      active: result.counts.ATIVA ?? 0,
      canceled: result.counts.CANCELADA ?? 0,
    },
    filters: {
      search: { placeholder: 'Buscar por cobrança, ocorrência ou cliente…' },
      kinds,
      situations: chargeStates.map((value) => ({
        value,
        label: operationalStatus[value],
      })),
    },
  };
}
export async function readControlDetails(
  reference: ControlReference,
): Promise<ControlDetailsResult> {
  if (reference.tab === 'incidents') {
    const result = await readOperationDetail<IncidentDetail>(
      'incidents',
      reference.id,
    );
    if (result.status !== 'ready')
      return { status: result.status === 'conflict' ? 'error' : result.status };
    const detail = result.details;
    return {
      status: 'ready',
      details: {
        tab: 'incidents',
        record: toIncident(detail),
        operational: detail,
        description: detail.description,
        registeredAt: detail.createdAt,
        returnNumber: detail.returnId
          ? operationRef(detail.returnId)
          : undefined,
        maintenanceCost:
          detail.estimatedCostCents === null
            ? undefined
            : {
                label: 'Estimativa de manutenção',
                amountCents: detail.estimatedCostCents,
              },
        relatedCharges: detail.charges.map((item) => ({
          key: item.id,
          number: operationRef(item.id),
          amountCents: item.valueCents,
          viewReference: { tab: 'charges', id: item.id },
        })),
      },
    };
  }
  const result = await readOperationDetail<ChargeDetail>(
    'additional-charges',
    reference.id,
  );
  if (result.status !== 'ready')
    return { status: result.status === 'conflict' ? 'error' : result.status };
  return {
    status: 'ready',
    details: {
      tab: 'charges',
      record: toCharge(result.details),
      operational: result.details,
      registeredAt: result.details.createdAt,
      notes: result.details.description,
    },
  };
}
