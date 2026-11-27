export type CatalogKind = 'categories' | 'kits';

export const catalogPageSizes = [4, 6, 15, 30] as const;

export type CatalogQuery = {
  search: string;
  status: 'all' | 'active' | 'inactive';
  page: number;
  pageSize: (typeof catalogPageSizes)[number];
};

export const catalogQueries: Record<CatalogKind, CatalogQuery> = {
  categories: { search: '', status: 'all', page: 1, pageSize: 6 },
  kits: { search: '', status: 'all', page: 1, pageSize: 4 },
};

// UI types. Map the actual API DTOs at the service boundary when available.
export type CatalogFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'conflict'
    | 'error';
};

export type CatalogRow = {
  id: string;
  name: string;
  description?: string;
  compositionSummary?: string;
  dailyRateCents?: number;
  status: 'active' | 'inactive';
  actions: {
    view: boolean;
    edit: boolean;
    deactivate: boolean;
    activate?: boolean;
  };
};

export type CatalogResult =
  | CatalogFailure
  | {
      status: 'ready';
      records: CatalogRow[];
      filteredTotal: number;
      counts: { total: number; active: number; inactive: number };
      canCreate: boolean;
      hasDescriptionField?: boolean;
    };

export type KitEquipment = {
  id: string;
  name: string;
  assetReference?: string;
  active: boolean;
  quantityTotal: number;
  dailyRateCents: number;
};
export type KitItem = { equipmentId: string; quantity: number };
export type KitItemDetails = KitItem & {
  name: string;
  assetReference?: string;
  active: boolean;
  quantityTotal: number;
  dailyRateCents: number;
};

export type CatalogFields = {
  name?: string;
  description?: string;
  dailyRate?: string;
  items?: KitItem[];
};
export type CatalogErrors = Partial<Record<keyof CatalogFields, string>>;

export type CatalogDetailsResult =
  | CatalogFailure
  | {
      status: 'ready';
      record: CatalogRow;
      equipmentCount?: number;
      composition?: KitItemDetails[];
      createdAt?: string;
      updatedAt?: string;
      editableFields?: {
        name?: string;
        description?: string;
        dailyRate?: string;
        items?: KitItemDetails[];
      };
    };

export type KitEquipmentResult =
  CatalogFailure | { status: 'ready'; equipment: KitEquipment[] };

export type CatalogChange =
  | { kind: CatalogKind; operation: 'create'; fields: CatalogFields }
  | {
      kind: CatalogKind;
      operation: 'update';
      id: string;
      fields: CatalogFields;
    }
  | { kind: CatalogKind; operation: 'deactivate' | 'activate'; id: string };

export type CatalogChangeResult =
  | CatalogFailure
  | { status: 'invalid'; errors: CatalogErrors; message?: string }
  | { status: 'success' };
