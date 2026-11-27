export const equipmentPageSizes = [8, 15, 30] as const;

export type EquipmentStatus = 'active' | 'inactive';
export type EquipmentQuery = {
  search: string;
  status: 'all' | EquipmentStatus;
  categoryId?: string;
  page: number;
  pageSize: (typeof equipmentPageSizes)[number];
};

export const initialEquipmentQuery: EquipmentQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 8,
};

export type EquipmentFields = Partial<
  Record<
    'name' | 'characteristics' | 'categoryId' | 'initialQuantity' | 'dailyRate',
    string
  >
>;
export type RequiredEquipmentFields = Required<EquipmentFields>;

export type EquipmentRow = {
  id: string;
  name: string;
  assetReference?: string;
  categoryName: string;
  categoryId: string;
  quantityTotal: number;
  dailyRateCents: number;
  registrationStatus: EquipmentStatus;
  actions: {
    view: boolean;
    edit: boolean;
    deactivate: boolean;
    activate: boolean;
    stock: boolean;
  };
};

export type EquipmentFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'conflict'
    | 'error';
};

export type EquipmentResult =
  | EquipmentFailure
  | {
      status: 'ready';
      equipment: EquipmentRow[];
      filteredTotal: number;
      counts: { total: number; active: number; inactive: number };
      canCreate: boolean;
    };

export type EquipmentDetailsResult =
  | EquipmentFailure
  | {
      status: 'ready';
      equipment: EquipmentRow;
      characteristics?: string;
      createdAt?: string;
      updatedAt?: string;
      editableFields?: EquipmentFields;
    };

export type EquipmentCategoriesResult =
  | EquipmentFailure
  | {
      status: 'ready';
      categories: { id: string; name: string; active: boolean }[];
    };

export type EquipmentChange =
  | { operation: 'create'; fields: RequiredEquipmentFields }
  | { operation: 'update'; id: string; fields: EquipmentFields }
  | { operation: 'deactivate' | 'activate'; id: string };

export type EquipmentChangeResult =
  | EquipmentFailure
  | { status: 'invalid'; errors: EquipmentFields; message?: string }
  | { status: 'success' };

export type StockMovementInput = {
  type: 'ENTRADA' | 'BAIXA' | 'AJUSTE';
  quantity: number;
  reason: string;
};

export type StockHistory =
  | EquipmentFailure
  | {
      status: 'ready';
      quantityTotal: number;
      canMove: boolean;
      immediateAvailable?: number | string;
      immediateDeficit?: number | string;
      externalQuantity?: number | string;
      damagedQuantity?: number | string;
      lostQuantity?: number | string;
      maintenanceQuantity?: number | string;
      unrecoverableQuantity?: number | string;
      filteredTotal: number;
      movements: (StockMovementInput & {
        id: string;
        createdAt: string;
        registeredBy: string;
        incidentId?: string | null;
        maintenanceId?: string | null;
      })[];
    };

export type StockChangeResult =
  | EquipmentFailure
  | {
      status:
        | 'stock-reduction-conflicts-with-reservations'
        | 'equipment-incident-pending';
      message: string;
    }
  | { status: 'success' | 'invalid' | 'insufficient-stock' | 'stock-limit' };
