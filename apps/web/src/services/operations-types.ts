export const incidentKinds = {
  ATRASO: { label: 'Atraso', tone: 'delay' },
  AVARIA: { label: 'Avaria', tone: 'damage' },
  PERDA: { label: 'Perda', tone: 'loss' },
} as const;
export type IncidentKind = keyof typeof incidentKinds;
export const operationalStatus = {
  PENDENTE: 'Pendente',
  EM_TRATAMENTO: 'Em tratamento',
  RESOLVIDA: 'Resolvida',
  DESCARTADA: 'Descartada',
  ATIVA: 'Ativa',
  CANCELADA: 'Cancelada',
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDA: 'Concluída',
} as const;
export const operationalOrigin = {
  PRELIMINAR: 'Relato preliminar',
  VISTORIA: 'Vistoria',
  RECUPERACAO_COM_AVARIA: 'Recuperação com avaria',
} as const;
export type EquipmentReference = {
  id: string;
  name: string;
  quantity?: number | string;
};
type OperationalEquipment = {
  id: string;
  nome: string;
  quantidadeTotal: number;
};
export type AffectedReservation = {
  id: string;
  name: string;
  shortage: number | string;
};
export type Incident = {
  id: string;
  reservationId: string;
  client: string;
  event: string;
  equipment: OperationalEquipment | null;
  kit: { id: string; nome: string } | null;
  type: IncidentKind;
  origin: keyof typeof operationalOrigin;
  status: 'PENDENTE' | 'EM_TRATAMENTO' | 'RESOLVIDA' | 'DESCARTADA';
  description: string;
  quantity: number | null;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
  registeredBy: string;
};
export type Regularization = {
  id: string;
  type: 'REPARO' | 'RECUPERACAO' | 'TRANSFERENCIA_AVARIA' | 'BAIXA_DEFINITIVA';
  quantity: number;
  reason: string;
  effectiveAt: string;
  registeredBy: string;
  destinationId?: string | null;
  maintenanceId?: string | null;
  movementId?: string | null;
};
export type IncidentDetail = Incident & {
  balance: {
    original: number;
    pending: number;
    awaiting: number;
    maintenance: number;
    unrecoverable: number;
    recovered: number;
    transferred: number;
    writtenOff: number;
  };
  returnId?: string;
  inspectionDescription?: string | null;
  startAt: string;
  endAt: string;
  returnedAt?: string;
  delayMilliseconds?: number;
  resolvedAt: string | null;
  resolvedBy?: string;
  discardReason: string | null;
  estimatedCostCents: number | null;
  annotations: {
    text?: string;
    createdAt: string;
    registeredById: string;
    estimatedCostCents?: number | null;
  }[];
  annotationsIncomplete?: boolean;
  transferFrom?: string | null;
  maintenance: {
    id: string;
    status: 'EM_ANDAMENTO' | 'CONCLUIDA';
    description: string;
    quantity: number;
    startAt: string;
    completedAt: string | null;
  }[];
  charges: {
    id: string;
    status: 'ATIVA' | 'CANCELADA';
    valueCents: number;
    description: string;
  }[];
  regularizations: Regularization[];
  affectedReservations?: AffectedReservation[];
  permissions: Record<
    | 'complement'
    | 'charge'
    | 'resolve'
    | 'maintenance'
    | 'recover'
    | 'writeOff',
    boolean
  >;
};
export type Charge = {
  id: string;
  incidentId: string;
  incidentType: IncidentKind;
  reservationId: string;
  client: string;
  description: string;
  valueCents: number;
  status: 'ATIVA' | 'CANCELADA';
  registeredBy: string;
  createdAt: string;
  canceledAt: string | null;
  canceledBy?: string;
  cancellationReason: string | null;
};
export type ChargeDetail = Charge & { permissions: { cancel: boolean } };
export type Maintenance = {
  id: string;
  equipment: OperationalEquipment;
  incidentId: string | null;
  reservationId?: string;
  status: 'EM_ANDAMENTO' | 'CONCLUIDA';
  description: string;
  quantity: number;
  startAt: string;
  completedAt: string | null;
  releasedAt: string | null;
  recovered: number | null;
  unrecoverable: number | null;
  costCents: number | null;
  registeredBy: string;
  completedBy?: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};
export type MaintenanceDetail = Maintenance & {
  pending: number;
  writtenOff: number;
  regularizations: Regularization[];
  affectedReservations?: AffectedReservation[];
  permissions: Record<'edit' | 'complete' | 'writeOff', boolean>;
};
export type OperationName =
  | 'preliminary'
  | 'complement'
  | 'resolve'
  | 'charge'
  | 'cancel-charge'
  | 'recover'
  | 'incident-write-off'
  | 'maintenance-create'
  | 'maintenance-edit'
  | 'maintenance-complete'
  | 'maintenance-write-off';
export const operationRef = (id?: string | null) =>
  id?.slice(0, 8).toUpperCase() ?? '—';
export const operationLabels: Record<OperationName, string> = {
  preliminary: 'Registrar ocorrência preliminar',
  complement: 'Complementar ocorrência',
  resolve: 'Resolver atraso',
  charge: 'Registrar cobrança',
  'cancel-charge': 'Cancelar cobrança',
  recover: 'Registrar recuperação',
  'incident-write-off': 'Registrar baixa definitiva',
  'maintenance-create': 'Registrar manutenção',
  'maintenance-edit': 'Editar manutenção',
  'maintenance-complete': 'Concluir manutenção',
  'maintenance-write-off': 'Registrar baixa definitiva',
};
