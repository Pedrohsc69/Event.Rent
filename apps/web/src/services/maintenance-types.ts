import type { EquipmentRow } from './equipment-types';
import type { MaintenanceDetail } from './operations-types';

export const maintenancePageSizes = [5, 10, 20] as const;
export type MaintenanceQuery = {
  search: string;
  status: string;
  period?: { startDate: string; endDate: string };
  page: number;
  pageSize: (typeof maintenancePageSizes)[number];
};

export const initialMaintenanceQuery: MaintenanceQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 5,
};

// Presentation tones and indicator keys. The adapter maps actual API states.
type MaintenanceMetric = 'inProgress' | 'completed';
export type MaintenanceRow = {
  key: string;
  number: string;
  equipment: Pick<EquipmentRow, 'name' | 'assetReference'> & {
    categoryName?: string;
  };
  registeredAt?: string;
  situation: { label: string; tone: MaintenanceMetric | 'neutral' };
  // Supplied only when the current actor may consult the record.
  viewId?: string;
};

type MaintenanceCost = { label: string; amountCents: number };
export type MaintenanceDetails = {
  record: MaintenanceRow;
  operational: MaintenanceDetail;
  problem?: string;
  completedAt?: string;
  reservationNumber?: string;
  returnNumber?: string;
  costs?: MaintenanceCost[];
  incident?: {
    number: string;
    damageType?: string;
    description?: string;
    cost?: MaintenanceCost;
  };
  // Operational availability reported by the backend.
  availabilityLabel?: string;
  notes?: string;
};

export type MaintenanceFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'error';
};

export type MaintenanceResult =
  | MaintenanceFailure
  | {
      status: 'ready';
      rows: MaintenanceRow[];
      filteredTotal: number;
      metrics?: {
        counts: Partial<Record<MaintenanceMetric, number>>;
        denominator?: { count: number; label: string };
      };
      filters: {
        search?: { placeholder: string };
        situations: { value: string; label: string }[];
        period?: { description: string };
      };
    };

export type MaintenanceDetailsResult =
  MaintenanceFailure | { status: 'ready'; details: MaintenanceDetails };
