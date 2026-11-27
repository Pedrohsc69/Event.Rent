import type { ChargeDetail, IncidentDetail } from './operations-types';

export const controlPageSizes = [5, 6, 10, 20] as const;
export type ControlTab = 'incidents' | 'charges';
export type ControlQuery = {
  search: string;
  kind: string;
  status: string;
  page: number;
  pageSize: (typeof controlPageSizes)[number];
  origin?: string;
  confirmed?: string;
  period?: { startDate: string; endDate: string };
};

export const initialControlQueries: Record<ControlTab, ControlQuery> = {
  incidents: { search: '', kind: 'all', status: 'all', page: 1, pageSize: 6 },
  charges: { search: '', kind: 'all', status: 'all', page: 1, pageSize: 5 },
};

// Display categories and tones are mapped by the adapter from verified data.
type IncidentCategory = 'damage' | 'delay' | 'loss';
type KindBadge = { label: string; tone: IncidentCategory | 'neutral' };
type SituationBadge = {
  label: string;
  tone: 'blue' | 'amber' | 'green' | 'neutral';
};
export type ControlReference = { tab: ControlTab; id: string };
type RecordIdentity = {
  key: string;
  number: string;
  reservationNumber: string;
  clientName: string;
  viewReference?: ControlReference;
};
export type IncidentRow = RecordIdentity & {
  kind: KindBadge;
  item?: { name: string; reference?: string; quantity?: number };
  situation?: SituationBadge;
  confirmation?: string;
};
export type ChargeRow = RecordIdentity & {
  incident: { number: string; viewReference?: ControlReference };
  reason: KindBadge;
  amountCents?: number;
  situation?: SituationBadge;
};
type IncidentDetails = {
  tab: 'incidents';
  operational: IncidentDetail;
  record: IncidentRow;
  registeredAt?: string;
  description?: string;
  returnNumber?: string;
  damageType?: string;
  maintenanceCost?: { label: string; amountCents: number };
  relatedCharges?: {
    key: string;
    number: string;
    amountCents?: number;
    viewReference?: ControlReference;
  }[];
};
type ChargeDetails = {
  tab: 'charges';
  operational: ChargeDetail;
  record: ChargeRow;
  registeredAt?: string;
  notes?: string;
};

export type ControlFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'error';
};
type FilterOption = { value: string; label: string };
export type ControlRecordsResult<Row> =
  | ControlFailure
  | {
      status: 'ready';
      rows: Row[];
      filteredTotal: number;
      counts?: { total: number } & Partial<
        Record<
          | IncidentCategory
          | 'active'
          | 'canceled'
          | 'pending'
          | 'inProgress'
          | 'resolved'
          | 'discarded',
          number
        >
      >;
      filters: {
        search?: { placeholder: string };
        kinds: FilterOption[];
        situations?: FilterOption[];
      };
    };
export type ControlDetailsResult =
  | ControlFailure
  | { status: 'ready'; details: IncidentDetails | ChargeDetails };
