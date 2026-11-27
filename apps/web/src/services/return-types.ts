import type { HandoffMetadata } from './handoffs';
import type { IncidentKind } from './operations-types';
export const returnPageSizes = [7, 14, 28] as const;

export type ReturnQuery = {
  search: string;
  status: string;
  period?: { startDate: string; endDate: string };
  page: number;
  pageSize: (typeof returnPageSizes)[number];
};

export const initialReturnQuery: ReturnQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 7,
};

// Frontend presentation models. Domain situations, date rules, and sources
// for pending rows must be mapped by the adapter from the verified API.
export type ReturnReference =
  { kind: 'return'; id: string } | { kind: 'reservation'; id: string };

export type ReturnRow = {
  key: string;
  number?: string;
  clientName: string;
  clientDocument?: string;
  eventName: string;
  rentalPeriod: { startDate: string; endDate: string };
  startAt: string;
  endAt: string;
  schedule?: {
    expectedAt?: string;
    completedAt?: string;
    note?: string;
    delayLabel?: string;
  };
  situation: {
    label: string;
    tone: 'returned' | 'overdue' | 'pending' | 'neutral';
  };
  detailsReference?: ReturnReference;
};

export type ReturnDetails = HandoffMetadata & {
  record: ReturnRow;
  reservationNumber?: string;
  items: {
    id: string;
    number?: string;
    name: string;
    kindLabel: string;
    expectedQuantity?: number | string;
    returnedQuantity?: number;
    fit?: number;
    damaged?: number;
    lost?: number;
    damageDescription?: string;
    lossDescription?: string;
    condition?: string;
    notes?: string;
  }[];
  incidents?: {
    id: string;
    label: string;
    itemLabel?: string;
    summary?: string;
  }[];
  preliminaryIncidents?: {
    id: string;
    type: IncidentKind;
    equipmentId: string | null;
    quantity: number | null;
    description: string;
  }[];
  notes?: string;
};

export type ReturnFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'error';
};

export type ReturnsResult =
  | ReturnFailure
  | {
      status: 'ready';
      rows: ReturnRow[];
      filteredTotal: number;
      counts?: Partial<Record<'returned' | 'overdue' | 'pending', number>>;
      percentages?: Partial<
        Record<'overdue' | 'pending', { ratio: number; basisLabel: string }>
      >;
      filters: {
        search?: { placeholder: string };
        situations: { value: string; label: string }[];
        period?: { description: string };
      };
    };

export type ReturnDetailsResult =
  ReturnFailure | { status: 'ready'; details: ReturnDetails };
