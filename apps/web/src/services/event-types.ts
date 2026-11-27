export const eventPageSizes = [7, 15, 30] as const;
export type EventQuery = {
  search: string;
  status: 'all' | 'active' | 'inactive';
  page: number;
  pageSize: (typeof eventPageSizes)[number];
};

export const initialEventQuery: EventQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 7,
};

export type EventPeriod = { startAt?: string; endAt?: string };
export type EventFields = {
  clientId?: string;
  startDate?: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
  name?: string;
  location?: string;
  description?: string;
};
export type EventErrors = Partial<Record<keyof EventFields, string>>;

export type EventRow = EventPeriod & {
  id: string;
  name: string;
  client: { id: string; name: string };
  location?: string;
  status: 'active' | 'inactive';
  actions: {
    view: boolean;
    edit: boolean;
    deactivate: boolean;
    activate: boolean;
  };
};

export type EventFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'conflict'
    | 'error';
};
export type EventOption = {
  id: string;
  name: string;
  clientId: string;
  startAt: string;
  endAt: string;
};
export type EventOptionsResult =
  EventFailure | { status: 'ready'; events: EventOption[] };
export type EventClientsResult =
  | EventFailure
  | {
      status: 'ready';
      clients: { id: string; name: string; reference: string }[];
    };
export type EventResult =
  | EventFailure
  | {
      status: 'ready';
      events: EventRow[];
      filteredTotal: number;
      counts: { total: number; active: number; inactive: number };
      canCreate: boolean;
    };

export type EventDetailsResult =
  | EventFailure
  | {
      status: 'ready';
      event: EventRow;
      description?: string;
      createdAt?: string;
      updatedAt?: string;
      editableFields?: EventFields;
    };

export type EventChange =
  | { operation: 'create'; fields: EventFields }
  | { operation: 'update'; id: string; fields: EventFields }
  | { operation: 'deactivate' | 'activate'; id: string };

export type EventChangeResult =
  | EventFailure
  | { status: 'invalid'; errors: EventErrors; message?: string }
  | { status: 'success' };
