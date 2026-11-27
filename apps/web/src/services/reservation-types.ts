export type ReservationPeriod = { startDate: string; endDate: string };

export const reservationPageSizes = [7, 14, 28] as const;
export type ReservationQuery = {
  search: string;
  status: string;
  period?: ReservationPeriod;
  page: number;
  pageSize: (typeof reservationPageSizes)[number];
};

export const initialReservationQuery: ReservationQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 7,
};

// View models for the frontend. The adapter will map the backend contract.
export type ReservationCard = 'reserved' | 'rented' | 'returned' | 'cancelled';
type ReservationBadgeTone = ReservationCard | 'delivered' | 'neutral';

export type ReservationRow = {
  id: string;
  number: string;
  clientName: string;
  clientDocument?: string;
  eventName: string;
  period: { startAt: string; endAt: string };
  periodNote?: string;
  totalCents: number;
  billingUnits: number;
  situation: { label: string; tone: ReservationBadgeTone };
  deliveryRecorded?: boolean;
  deliveryId?: string;
  returnId?: string;
  returnLate?: boolean;
  damaged?: number;
  lost?: number;
  risk?: {
    equipmentId: string;
    equipmentName: string;
    shortageQuantity: number | string;
    requestedQuantity?: number | string;
    availableQuantity?: number | string;
    peakCommitted?: number | string;
    reasons?: string[];
  }[];
  permissions: {
    view: boolean;
    cancel: boolean;
    edit: boolean;
    deliver: boolean;
    receive: boolean;
  };
};

export type ReservationDetails = {
  reservation: ReservationRow;
  sourceQuote: { id: string; number: string; canView: boolean };
  items: {
    id: string;
    name: string;
    kindLabel: string;
    quantity: number;
    unitPriceCents: number;
    totalCents: number;
    components: { name: string; perKit: number; quantity: number | string }[];
  }[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  deliveryNote?: string;
  returnNote?: string;
  operational?: {
    incidents: {
      id: string;
      type: 'ATRASO' | 'AVARIA' | 'PERDA';
      status: 'PENDENTE' | 'EM_TRATAMENTO' | 'RESOLVIDA' | 'DESCARTADA';
      description: string;
      confirmedAt: string | null;
    }[];
    charges: {
      id: string;
      incidentId: string;
      description: string;
      status: 'ATIVA' | 'CANCELADA';
      valueCents: number;
    }[];
    maintenance: {
      id: string;
      description: string;
      status: 'EM_ANDAMENTO' | 'CONCLUIDA';
    }[];
    activeChargesCents: number | string;
    operationTotalCents: number | string;
    deliveredEquipment: {
      id: string;
      name: string;
      quantity: number | string;
    }[];
  };
};

export type ReservationFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'error';
};

export type ReservationsResult =
  | ReservationFailure
  | {
      status: 'ready';
      rows: ReservationRow[];
      filteredTotal: number;
      counts?: { total: number } & Partial<Record<ReservationCard, number>>;
      filters: {
        search?: { placeholder: string };
        situations: { value: string; label: string }[];
        period?: { description: string };
      };
      canCancel: boolean;
    };

export type ReservationDetailsResult =
  ReservationFailure | { status: 'ready'; details: ReservationDetails };

export type ReservationCancelResult =
  ReservationFailure | { status: 'success' | 'delivery-recorded' | 'conflict' };

export type AvailabilityEquipment = {
  equipmentId: string;
  equipmentName: string;
  physicalStock: number;
  peakCommitted: number | string;
  operationalDeficit?: number | string;
  availableQuantity: number;
  requestedQuantity: number | string;
  shortageQuantity: number | string;
  sufficient: boolean;
};
export type AvailabilityReport = {
  available: boolean;
  canConvert: boolean;
  checkedAt: string;
  rentalStart: string;
  rentalEnd: string;
  equipment: AvailabilityEquipment[];
  kitOptions: {
    itemId: string;
    name: string;
    isolatedCapacity: number | string;
  }[];
  blockers: { code: string; entityName?: string }[];
  reservationId?: string;
};
export type QuoteAvailabilityResult =
  | ReservationFailure
  | { status: 'conflict' }
  | ({ status: 'ready' } & AvailabilityReport);
export type QuoteConversionResult =
  | ReservationFailure
  | { status: 'success'; id: string }
  | {
      status: 'conflict';
      code: string;
      report?: AvailabilityReport;
      reservationId?: string;
    };
export type EquipmentAvailabilityResult =
  | ReservationFailure
  | { status: 'invalid' | 'conflict' }
  | ({
      status: 'ready';
      startAt: string;
      endAt: string;
      active: boolean;
      externalQuantity?: number | string;
      damagedQuantity?: number | string;
      lostQuantity?: number | string;
      immediateAvailable?: number | string;
      immediateDeficit?: number | string;
    } & AvailabilityEquipment);
