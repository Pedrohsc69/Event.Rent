import type { HandoffMetadata } from './handoffs';
export const deliveryPageSizes = [7, 14, 28] as const;

export type DeliveryQuery = {
  search: string;
  status: string;
  period?: { startDate: string; endDate: string };
  page: number;
  pageSize: (typeof deliveryPageSizes)[number];
};

export const initialDeliveryQuery: DeliveryQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 7,
};

// Presentation models. A pending row may come from a reservation if the API
// supports it. These discriminators do not represent backend status codes.
export type DeliveryReference =
  { kind: 'delivery'; id: string } | { kind: 'reservation'; id: string };

export type DeliveryRow = {
  key: string;
  number?: string;
  clientName: string;
  clientDocument?: string;
  eventName: string;
  eventLocation?: string;
  rentalPeriod: { startDate: string; endDate: string };
  startAt: string;
  endAt: string;
  rentalPeriodNote?: string;
  schedule?: {
    expectedAt?: string;
    completedAt?: string;
    receivedBy?: string;
  };
  situation: { label: string; tone: 'completed' | 'pending' | 'neutral' };
  // Only supplied after the adapter verifies that details are authorized.
  detailsReference?: DeliveryReference;
};

export type DeliveryDetails = HandoffMetadata & {
  delivery: DeliveryRow;
  reservationNumber?: string;
  items: {
    id: string;
    name: string;
    kindLabel: string;
    quantity: number;
    components: { id: string; name: string; quantity: number }[];
  }[];
  notes?: string;
};

export type DeliveryFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'error';
};

export type DeliveriesResult =
  | DeliveryFailure
  | {
      status: 'ready';
      rows: DeliveryRow[];
      filteredTotal: number;
      counts?: { total: number; completed?: number; pending?: number };
      filters: {
        search?: { placeholder: string };
        situations: { value: string; label: string }[];
        period?: { description: string };
      };
    };

export type DeliveryDetailsResult =
  DeliveryFailure | { status: 'ready'; details: DeliveryDetails };
