export type ClientKind = 'individual' | 'company';
export type ClientStatus = 'active' | 'inactive';
export type ClientField = 'name' | 'document' | 'email' | 'phone';
export type ClientFields = Partial<Record<ClientField, string>>;

export const clientPageSizes = [7, 15, 30] as const;
export type ClientQuery = {
  search: string;
  status: 'all' | ClientStatus;
  page: number;
  pageSize: (typeof clientPageSizes)[number];
  nameOrder?: 'asc' | 'desc';
};

export const initialClientQuery: ClientQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 7,
};

export type ClientRow = {
  id: string;
  kind: ClientKind;
  name: string;
  // Only the display value authorized by the backend, including any masking.
  documentLabel?: string;
  phone?: string;
  email?: string;
  city?: string;
  state?: string;
  status: ClientStatus;
  actions: {
    view: boolean;
    edit: boolean;
    activate: boolean;
    deactivate: boolean;
  };
};

export type ClientCounts = { total: number; active: number; inactive: number };
export type ClientsFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'conflict'
    | 'error';
};
export type ClientsResult =
  | ClientsFailure
  | {
      status: 'ready';
      clients: ClientRow[];
      filteredTotal: number;
      counts: ClientCounts;
      canCreate: boolean;
      canSortByName: boolean;
    };

export type ClientDetailsResult =
  | ClientsFailure
  | { status: 'ready'; client: ClientRow; editableFields?: ClientFields };

export type ClientMutation =
  | { operation: 'create'; kind: ClientKind; fields: ClientFields }
  | { operation: 'update'; id: string; fields: ClientFields }
  | { operation: 'activate' | 'deactivate'; id: string };

export type ClientMutationResult =
  | ClientsFailure
  | { status: 'invalid'; errors: ClientFields; message?: string }
  | { status: 'success' };
